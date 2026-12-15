<%@ page contentType="text/html;charset=UTF-8" language="java" %>
<%@ page import="java.util.*, com.studentanalytics.model.*, com.studentanalytics.util.ViewUtil" %>
<%
    String ctx = request.getContextPath();
    String navActive = "dashboard";
    @SuppressWarnings("unchecked")
    List<Student> students = (List<Student>) request.getAttribute("students");
    @SuppressWarnings("unchecked")
    List<SchoolClass> sections = (List<SchoolClass>) request.getAttribute("classes");
    String filterLabel = (String) request.getAttribute("filterLabel");
    String filterId = (String) request.getAttribute("filterId");
    Double classAverage = (Double) request.getAttribute("classAverage");
    Double passPercentage = (Double) request.getAttribute("passPercentage");
    Integer ungraded = (Integer) request.getAttribute("ungradedCount");
    String json = (String) request.getAttribute("dashboardJson");
    String message = (String) request.getAttribute("message");
    if (sections == null) sections = new ArrayList<SchoolClass>();
    if (students == null) students = new ArrayList<Student>();
    if (ungraded == null) ungraded = 0;
    Student topper = students.isEmpty() ? null : students.get(0);
    Student lowest = students.isEmpty() ? null : students.get(students.size() - 1);
%>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Dashboard | Student Performance Analyser</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="<%= ctx %>/css/style.css">
</head>
<body>
  <header class="topbar">
    <a class="brand" href="<%= ctx %>/" aria-label="Student Performance Analyser, home">
      <img class="brand-logo" src="<%= ctx %>/images/logo-mark.png" alt="" width="48" height="38">
      <span class="brand-text"><span class="brand-name">Student Performance Analyser</span><small><%= filterLabel == null ? "Analytics dashboard" : ViewUtil.esc(filterLabel) + " &middot; analytics dashboard" %></small></span>
    </a>
    <%@ include file="nav-teacher.jspf" %>
  </header>

  <main class="wide">
    <% if (message != null) { %>
      <div class="alert ok" role="status"><%= ViewUtil.esc(message) %></div>
    <% } %>

    <% if (!sections.isEmpty() || filterId != null) { %>
      <nav class="chips no-print" aria-label="Filter by section">
        <a class="chip" href="<%= ctx %>/students?action=dashboard"<%= filterId == null ? " aria-current=\"true\"" : "" %>>All students</a>
        <% for (SchoolClass sc : sections) { %>
          <a class="chip" href="<%= ctx %>/students?action=dashboard&amp;classId=<%= sc.getId() %>"<%= String.valueOf(sc.getId()).equals(filterId) ? " aria-current=\"true\"" : "" %>><%= ViewUtil.esc(sc.getName()) %></a>
        <% } %>
        <a class="chip" href="<%= ctx %>/students?action=dashboard&amp;classId=none"<%= "none".equals(filterId) ? " aria-current=\"true\"" : "" %>>Unassigned</a>
      </nav>
    <% } %>

    <% if (students.isEmpty()) { %>
      <section class="sheet">
        <h2>No results to chart yet</h2>
        <p class="empty">The dashboard appears once at least one student in this view has marks in a subject.</p>
        <div class="actions">
          <a class="btn" href="<%= ctx %>/students?action=new">Add a student</a>
        </div>
      </section>
    <% } else { %>

      <div class="summary">
        <div class="stat">
          <div class="label">Students charted</div>
          <div class="value"><%= students.size() %></div>
          <% if (ungraded > 0) { %><div class="detail"><%= ungraded %> without marks left out</div><% } %>
        </div>
        <div class="stat">
          <div class="label">Class average</div>
          <div class="value"><%= ViewUtil.pct(classAverage == null ? 0 : classAverage) %></div>
        </div>
        <div class="stat">
          <div class="label">Passing every subject</div>
          <div class="value"><%= ViewUtil.pct(passPercentage == null ? 0 : passPercentage) %></div>
        </div>
        <div class="stat">
          <div class="label">Top performer</div>
          <div class="value"><%= ViewUtil.esc(topper.getName()) %></div>
          <div class="detail"><%= ViewUtil.pct(topper.getPercentage()) %></div>
        </div>
        <div class="stat">
          <div class="label">Needs most support</div>
          <div class="value"><%= ViewUtil.esc(lowest.getName()) %></div>
          <div class="detail"><%= ViewUtil.pct(lowest.getPercentage()) %></div>
        </div>
      </div>

      <noscript><div class="alert">The charts need JavaScript. Turn it on, or use the <a href="<%= ctx %>/students">class report</a> for the same numbers as a table.</div></noscript>

      <section class="sheet dash-toolbar no-print" aria-label="Chart controls">
        <div>
          <label for="dashSubject">Show results for</label>
          <select id="dashSubject"><option value="">Overall percentage</option></select>
        </div>
        <p class="readonly-note">Applies to the score distribution, top 5 / bottom 5 and class average charts. Grades and subject comparison always cover all subjects.</p>
      </section>

      <div class="dash-grid">
        <section class="sheet span-7" aria-labelledby="distTitle">
          <h2 id="distTitle">Performance distribution <span class="dash-sub" id="distView">Overall percentage</span></h2>
          <div id="histogram" class="chart"></div>
          <div id="bandDetail" class="band-detail" aria-live="polite"></div>
        </section>

        <section class="sheet span-5" aria-labelledby="gradeTitle">
          <h2 id="gradeTitle">Grade distribution</h2>
          <div class="donut-wrap">
            <div id="gradeDonut" class="chart donut"></div>
            <ul id="gradeLegend" class="legend-list"></ul>
          </div>
        </section>

        <section class="sheet span-12" aria-labelledby="subjTitle">
          <div class="chart-head">
            <h2 id="subjTitle">Subject-wise comparison</h2>
            <div class="seg no-print" role="group" aria-label="Subject metric" id="subjectMetric">
              <button type="button" data-metric="all" aria-pressed="true">Compare all</button>
              <button type="button" data-metric="average" aria-pressed="false">Average</button>
              <button type="button" data-metric="highest" aria-pressed="false">Highest</button>
              <button type="button" data-metric="lowest" aria-pressed="false">Lowest</button>
              <button type="button" data-metric="passRate" aria-pressed="false">Pass rate</button>
            </div>
          </div>
          <div id="subjectLegend" class="legend-inline"></div>
          <div id="subjectChart" class="chart"></div>
        </section>

        <section class="sheet span-6" aria-labelledby="topTitle">
          <h2 id="topTitle">Top 5 performers <span class="dash-sub" id="topView"></span></h2>
          <ol id="topList" class="rank-list"></ol>
        </section>

        <section class="sheet span-6" aria-labelledby="botTitle">
          <h2 id="botTitle">Bottom 5 performers <span class="dash-sub" id="botView"></span></h2>
          <ol id="bottomList" class="rank-list low"></ol>
          <p class="readonly-note" id="overlapNote" hidden>With fewer than 10 students the top 5 and bottom 5 overlap.</p>
        </section>

        <section class="sheet span-12" aria-labelledby="avgTitle">
          <h2 id="avgTitle">Class average <span class="dash-sub" id="avgView"></span></h2>
          <div class="avg-layout">
            <div class="avg-side">
              <div id="avgGauge" class="chart gauge"></div>
              <ul id="avgFacts" class="facts"></ul>
            </div>
            <div class="avg-main">
              <div class="legend-inline">
                <span><i class="sw above"></i>At or above average</span>
                <span><i class="sw below"></i>Below average</span>
                <span><i class="sw fail"></i>Below pass mark</span>
                <span><i class="sw avgline"></i>Class average</span>
              </div>
              <div id="avgRows" class="avg-rows"></div>
            </div>
          </div>
        </section>
      </div>

      <div class="actions no-print">
        <a class="btn secondary" href="<%= ctx %>/students<%= filterId == null ? "" : "?classId=" + filterId %>">Open class report</a>
        <button type="button" class="btn" onclick="window.print()">Print dashboard</button>
      </div>

      <div class="dash-tip" id="dashTip" role="tooltip" hidden></div>
      <script type="application/json" id="dashData" data-ctx="<%= ctx %>"><%= json %></script>
    <% } %>
  </main>
  <script src="<%= ctx %>/js/session.js"></script>
  <% if (!students.isEmpty()) { %><script src="<%= ctx %>/js/dashboard.js"></script><% } %>
</body>
</html>
