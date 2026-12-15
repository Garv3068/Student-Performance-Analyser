package com.studentanalytics.util;

import com.studentanalytics.model.Student;
import com.studentanalytics.model.Subject;
import com.studentanalytics.model.SubjectStats;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Builds the JSON document the dashboard charts read (embedded in dashboard.jsp).
 * Written by hand so the project needs no JSON library. Text is escaped so that it can sit
 * safely inside a script tag: &lt;, &gt; and &amp; are written as hex escapes.
 */
public final class DashboardJson {

    private DashboardJson() {
        // utility class, no instances
    }

    /**
     * @param ranked           students with grades and ranks assigned, best first
     * @param subjectStats     one entry per subject
     * @param gradeDistribution grade -> number of students, in display order
     */
    public static String build(List<Student> ranked, List<SubjectStats> subjectStats,
                               Map<String, Integer> gradeDistribution,
                               double classAverage, double passPercentage) {
        StringBuilder sb = new StringBuilder(1024 + ranked.size() * 160);

        sb.append("{\"summary\":{")
          .append("\"students\":").append(ranked.size())
          .append(",\"average\":").append(number(classAverage))
          .append(",\"passRate\":").append(number(passPercentage))
          .append(",\"passMark\":").append(number(Subject.DEFAULT_PASS_PERCENTAGE))
          .append("}");

        sb.append(",\"grades\":[");
        boolean first = true;
        for (Map.Entry<String, Integer> e : gradeDistribution.entrySet()) {
            if (!first) sb.append(',');
            first = false;
            sb.append("{\"grade\":").append(string(e.getKey()))
              .append(",\"count\":").append(e.getValue()).append('}');
        }
        sb.append(']');

        sb.append(",\"subjects\":[");
        first = true;
        for (SubjectStats st : subjectStats) {
            if (!first) sb.append(',');
            first = false;
            sb.append("{\"name\":").append(string(st.getSubjectName()))
              .append(",\"count\":").append(st.getStudentCount())
              .append(",\"average\":").append(number(st.getAveragePercentage()))
              .append(",\"highest\":").append(number(st.getHighestPercentage()))
              .append(",\"highestScorer\":").append(string(st.getHighestScorer()))
              .append(",\"lowest\":").append(number(st.getLowestPercentage()))
              .append(",\"lowestScorer\":").append(string(st.getLowestScorer()))
              .append(",\"passRate\":").append(number(st.getPassRate()))
              .append('}');
        }
        sb.append(']');

        sb.append(",\"students\":[");
        first = true;
        for (Student s : ranked) {
            if (!first) sb.append(',');
            first = false;
            sb.append("{\"id\":").append(string(s.getId()))
              .append(",\"name\":").append(string(s.getName()))
              .append(",\"section\":").append(string(s.getClassName()))
              .append(",\"rank\":").append(s.getRank())
              .append(",\"grade\":").append(string(s.getGrade()))
              .append(",\"pct\":").append(number(s.getPercentage()))
              .append(",\"subjects\":[");
            
            boolean firstSubject = true;
            
            for (Subject subject : s.getSubjects()) {
                if (!firstSubject) sb.append(',');
                firstSubject = false;
                sb.append("{\"name\":").append(string(subject.getName()))
                  .append(",\"pct\":").append(number(subject.getPercentage())).append('}');
            }
            sb.append("]}");
        }
        sb.append("]}");
        return sb.toString();
    }

    private static String number(double v) {
        if (Double.isNaN(v) || Double.isInfinite(v)) {
            return "0";
        }
        return String.format(Locale.ROOT, "%.2f", v);
    }

    private static String string(String s) {
        if (s == null) {
            return "\"\"";
        }
        StringBuilder sb = new StringBuilder(s.length() + 2).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"':  sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                case '<':  sb.append("\\u003c"); break;
                case '>':  sb.append("\\u003e"); break;
                case '&':  sb.append("\\u0026"); break;
                default:
                    if (c < 0x20 || c == 0x2028 || c == 0x2029) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
            }
        }
        return sb.append('"').toString();
    }
}
