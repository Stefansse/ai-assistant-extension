package com.research_asistant.dto;


import com.research_asistant.enumerations.ResearchOperation;
import lombok.Data;

import java.util.List;

@Data
public class ResearchRequest {

    private String content;                 // Selected text
    private ResearchOperation operation;    // Enum, not string

    // Follow-up support
    private String followUpQuestion;
    private List<String> history;
}