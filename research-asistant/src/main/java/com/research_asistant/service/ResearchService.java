package com.research_asistant.service;


import com.fasterxml.jackson.databind.ObjectMapper;
import com.research_asistant.dto.GeminiResponse;
import com.research_asistant.dto.ResearchRequest;
import com.research_asistant.enumerations.ResearchOperation;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;

import java.util.Map;

@Service
public class ResearchService {

    @Value("${gemini.api.url}")
    private String geminiApiUrl;

    @Value("${gemini.api.key}")
    private String geminiApiKey;

    private final WebClient webClient;

    private final ObjectMapper objectMapper;

    public ResearchService(WebClient.Builder webClientBuilder, ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.webClient = WebClient.builder().build();
    }


    public String processContent(ResearchRequest request) {

        validateRequest(request);

        String prompt = buildPrompt(request);

        Map<String, Object> requestBody = Map.of(
                "contents" , new Object[] {
                        Map.of("parts", new Object[]{
                                Map.of("text", prompt)
                        })
                }
        );

        String response = webClient.post()
                .uri(geminiApiUrl + geminiApiKey)
                .bodyValue(requestBody)
                .retrieve()
                .bodyToMono(String.class)
                .block();


        return extractTextFromResponse(response);

    }

    private String extractTextFromResponse(String response) {
        try {
            GeminiResponse geminiResponse = objectMapper.readValue(response, GeminiResponse.class);
            if (geminiResponse.getCandidates() != null && !geminiResponse.getCandidates().isEmpty()) {
                GeminiResponse.Candidate firstCandidate = geminiResponse.getCandidates().get(0);
                if (firstCandidate.getContent() != null &&
                        firstCandidate.getContent().getParts() != null &&
                        !firstCandidate.getContent().getParts().isEmpty()) {
                    return firstCandidate.getContent().getParts().get(0).getText();
                }
            }
            return "No content found in response";
        } catch (Exception e) {
            return "Error Parsing: " + e.getMessage();
        }
    }

    private String buildPrompt(ResearchRequest request) {
        StringBuilder prompt = new StringBuilder();

        switch (request.getOperation()) {
            case SUMMARIZE -> {
                prompt.append("""
            Provide a clear and concise summary of the following text.
            Use simple language and 3–5 sentences.

            Text:
            """);
                prompt.append(request.getContent());
            }

            case SUGGEST -> {
                prompt.append("""
            Based on the following text, suggest related topics and further reading.
            Use headings and bullet points.

            Text:
            """);
                prompt.append(request.getContent());
            }

            case FOLLOW_UP -> {
                prompt.append("""
            You are continuing a conversation about the following text.

            Original text:
            """);
                prompt.append(request.getContent());

                if (request.getHistory() != null && !request.getHistory().isEmpty()) {
                    prompt.append("\n\nPrevious discussion:\n");
                    request.getHistory()
                            .forEach(h -> prompt.append("- ").append(h).append("\n"));
                }

                prompt.append("\nUser question:\n");
                prompt.append(request.getFollowUpQuestion());
            }
        }

        return prompt.toString();
    }


    private void validateRequest(ResearchRequest request) {
        if (request.getOperation() == null) {
            throw new IllegalArgumentException("Operation is required");
        }

        if (request.getContent() == null || request.getContent().isBlank()) {
            throw new IllegalArgumentException("Content is required");
        }

        if (request.getOperation() == ResearchOperation.FOLLOW_UP &&
                (request.getFollowUpQuestion() == null || request.getFollowUpQuestion().isBlank())) {
            throw new IllegalArgumentException("Follow-up question is required");
        }
    }
}
