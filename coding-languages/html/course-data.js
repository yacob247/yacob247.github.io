window.COURSE = {
  "name": "HTML",
  "slug": "html",
  "tagline": "Build the structure of the web.",
  "description": "Learn meaningful, accessible HTML through documents, text, links, media, tables, forms and real projects.",
  "units": [
    "Web foundations",
    "Document structure",
    "Content and navigation",
    "Media, data and forms",
    "Accessibility and projects"
  ],
  "lessons": [
    {
      "id": 1,
      "title": "How the web and HTML work",
      "level": "Beginner",
      "summary": "Understand how browsers use HTML, CSS and JavaScript to create websites.",
      "concepts": [
        "HTML describes a document's structure and meaning; CSS controls presentation; JavaScript adds behaviour.",
        "Browsers parse HTML into a document tree called the DOM and combine it with styles, scripts, images and other resources."
      ],
      "example": "<h1>My first web page</h1>\n<p>HTML gives this content structure.</p>",
      "challenge": "Outline a page about a topic you enjoy. Identify its heading, sections, paragraphs and links.",
      "question": "What is HTML mainly responsible for?",
      "answer": "The structure and meaning of web content.",
      "unit": 1,
      "minutes": 12
    },
    {
      "id": 2,
      "title": "Create a valid HTML document",
      "level": "Beginner",
      "summary": "Build the standard skeleton of a modern HTML page.",
      "concepts": [
        "Start with <!doctype html>, then the html root, head and body elements. Set lang on html.",
        "The head contains metadata and resource links. The body contains visible content. Use UTF-8 and viewport metadata as a sound starting point."
      ],
      "example": "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>My first page</title>\n</head>\n<body>\n  <h1>Hello, web!</h1>\n</body>\n</html>",
      "challenge": "Create index.html with a language declaration, title, viewport metadata, heading and two paragraphs.",
      "question": "Which element contains visible page content?",
      "answer": "The body element.",
      "unit": 1,
      "minutes": 15
    },
    {
      "id": 3,
      "title": "Headings, paragraphs and text",
      "level": "Beginner",
      "summary": "Organise text with a meaningful hierarchy and semantic text elements.",
      "concepts": [
        "Use h1 to h6 for nested heading levels, not visual size. Use p for paragraphs, strong for importance and em for emphasis.",
        "A logical heading outline helps readers scan and helps assistive technologies navigate. Use blockquote for extended quotations and code or pre for code examples."
      ],
      "example": "<h1>Learning HTML</h1>\n<p>HTML gives a page its structure.</p>\n<h2>Why structure matters</h2>\n<p><strong>Semantic markup</strong> communicates meaning.</p>",
      "challenge": "Write a short article with one h1, three h2 sections and paragraphs. Add one important phrase using strong.",
      "question": "Why should headings follow a logical hierarchy?",
      "answer": "It creates a meaningful outline and improves navigation and accessibility.",
      "unit": 1,
      "minutes": 18
    },
    {
      "id": 4,
      "title": "Links and lists",
      "level": "Beginner",
      "summary": "Connect pages with hyperlinks and organise information into lists.",
      "concepts": [
        "An anchor uses href for its destination. Relative URLs point within your site; absolute URLs include the full address.",
        "Use ul for unordered groups and ol for ordered steps. Link text should explain the destination; descriptive labels are clearer than 'click here'."
      ],
      "example": "<nav aria-label=\"Main navigation\">\n  <a href=\"index.html\">Home</a>\n  <a href=\"about.html\">About</a>\n</nav>\n<ol><li>Plan</li><li>Write</li><li>Test</li></ol>",
      "challenge": "Create a navigation menu and numbered list describing a process. Link to another page in your project.",
      "question": "Which HTML element creates a hyperlink?",
      "answer": "The anchor element, written as a.",
      "unit": 2,
      "minutes": 12
    },
    {
      "id": 5,
      "title": "Images and media",
      "level": "Beginner",
      "summary": "Add images, audio and video with suitable alternatives.",
      "concepts": [
        "Use img with meaningful alt text when an image communicates information. Use an empty alt attribute for purely decorative images.",
        "Use figure and figcaption for captions. Audio and video should have controls and suitable captions or transcripts when needed."
      ],
      "example": "<figure>\n  <img src=\"campus.jpg\" alt=\"Students walking along a tree-lined campus path\">\n  <figcaption>A campus walkway.</figcaption>\n</figure>\n<video controls width=\"480\" src=\"lesson.mp4\"></video>",
      "challenge": "Add an image with useful alternative text and a caption. Explain why a decorative image may use empty alt text.",
      "question": "What should useful alt text communicate?",
      "answer": "The information or purpose of the image in its context.",
      "unit": 2,
      "minutes": 15
    },
    {
      "id": 6,
      "title": "Semantic page layout",
      "level": "Beginner",
      "summary": "Structure a page with meaningful layout elements.",
      "concepts": [
        "header introduces a page or section; nav groups navigation; main identifies dominant page content.",
        "article is self-contained; section groups a theme; aside holds related content; footer contains closing information. Use div only when no more meaningful element fits."
      ],
      "example": "<header><h1>Envizion Journal</h1></header>\n<nav aria-label=\"Primary\">…</nav>\n<main><article><h2>Featured story</h2><p>Story text…</p></article></main>\n<footer>© 2026</footer>",
      "challenge": "Plan a news article page and choose semantic elements for its header, navigation, story, related links and footer.",
      "question": "Which element identifies the dominant content of a page?",
      "answer": "The main element.",
      "unit": 3,
      "minutes": 18
    },
    {
      "id": 7,
      "title": "Tables for structured data",
      "level": "Beginner",
      "summary": "Represent information that genuinely belongs in rows and columns.",
      "concepts": [
        "Use table, thead, tbody and tfoot to organise tabular data. Use th for headers and td for data cells.",
        "Add a caption where useful and scope=\"col\" or scope=\"row\" to clarify header relationships. Do not use tables for layout; CSS Grid and Flexbox are designed for layout."
      ],
      "example": "<table>\n  <caption>Course timetable</caption>\n  <thead><tr><th scope=\"col\">Day</th><th scope=\"col\">Topic</th></tr></thead>\n  <tbody><tr><th scope=\"row\">Monday</th><td>HTML</td></tr></tbody>\n</table>",
      "challenge": "Build a comparison table for three courses with a caption and meaningful row and column headers.",
      "question": "Should tables be used to position a website sidebar?",
      "answer": "No. Tables should represent tabular data, not page layout.",
      "unit": 3,
      "minutes": 12
    },
    {
      "id": 8,
      "title": "Forms and input controls",
      "level": "Intermediate",
      "summary": "Collect user information with labelled, correctly typed controls.",
      "concepts": [
        "Connect each label to a control using matching for and id values. Choose email, password, number, date and checkbox input types appropriately.",
        "The name attribute identifies a field when form data is submitted. Placeholder text is not a replacement for a visible label. Group related choices with fieldset and legend."
      ],
      "example": "<form action=\"/signup\" method=\"post\">\n  <label for=\"email\">Email address</label>\n  <input id=\"email\" name=\"email\" type=\"email\" required>\n  <button type=\"submit\">Join</button>\n</form>",
      "challenge": "Create a contact form with name, email, topic and message fields. Add visible labels and suitable input types.",
      "question": "What connects a label to its input?",
      "answer": "The label for value matches the input id.",
      "unit": 3,
      "minutes": 15
    },
    {
      "id": 9,
      "title": "Validation and accessible forms",
      "level": "Intermediate",
      "summary": "Use built-in validation and clear grouping while understanding its limits.",
      "concepts": [
        "Attributes such as required, minlength, maxlength, min, max and pattern express useful constraints.",
        "Client-side validation improves usability but is not a security boundary. A real service must validate submitted data on the server. Explain errors in text and identify the affected field."
      ],
      "example": "<label for=\"message\">Message</label>\n<textarea id=\"message\" name=\"message\" minlength=\"10\" required></textarea>\n<fieldset><legend>Contact preference</legend>\n<label><input type=\"radio\" name=\"contact\" value=\"email\"> Email</label></fieldset>",
      "challenge": "Extend your form with a required email, a minimum-length message and grouped topic choices.",
      "question": "Why is browser-side validation not enough to protect submitted data?",
      "answer": "It can be bypassed, so the server must independently validate all submitted data.",
      "unit": 4,
      "minutes": 18
    },
    {
      "id": 10,
      "title": "Metadata and the document head",
      "level": "Intermediate",
      "summary": "Configure document titles, descriptions and linked resources.",
      "concepts": [
        "The title belongs in head and should be unique and descriptive. A meta description can summarise the page.",
        "Use link rel=\"stylesheet\" for CSS and rel=\"icon\" for a site icon. Metadata helps services interpret a page but does not guarantee a particular search ranking."
      ],
      "example": "<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n  <title>HTML Foundations | Envizion Academy</title>\n  <meta name=\"description\" content=\"Learn HTML through practical lessons.\">\n  <link rel=\"stylesheet\" href=\"styles.css\">\n</head>",
      "challenge": "Write a complete head section with charset, viewport, title, description and stylesheet link.",
      "question": "Where does the title element belong?",
      "answer": "Inside the head element.",
      "unit": 4,
      "minutes": 12
    },
    {
      "id": 11,
      "title": "Accessibility and useful attributes",
      "level": "Intermediate",
      "summary": "Make markup understandable and operable for more people and devices.",
      "concepts": [
        "Prefer native elements: use a button for an action and an anchor for navigation. Keep keyboard navigation logical and give controls and links meaningful names.",
        "Classes can be reused; an id should be unique within a document. data-* attributes store custom values for scripts. ARIA supplements HTML and incorrect ARIA can make accessibility worse."
      ],
      "example": "<button type=\"button\" aria-expanded=\"false\" aria-controls=\"help\">Show help</button>\n<section id=\"help\" hidden><h2>Help</h2><p>Guidance goes here.</p></section>",
      "challenge": "Review a page and list five changes that improve keyboard and screen-reader access.",
      "question": "Why prefer a native button over a clickable div?",
      "answer": "A button already provides the expected keyboard and accessibility behaviour.",
      "unit": 5,
      "minutes": 15
    },
    {
      "id": 12,
      "title": "HTML capstone: accessible multi-page portfolio",
      "level": "Advanced",
      "summary": "Combine semantic structure, navigation, media, forms and accessibility in a small website.",
      "concepts": [
        "Plan Home, Projects and Contact pages with consistent navigation and clear page purpose. Use logical headings and meaningful link text.",
        "Add informative images with alternatives and a labelled contact form. Test links, images, keyboard navigation and form labels. Keep files organised and document the site structure."
      ],
      "example": "<main>\n  <article>\n    <h1>Selected projects</h1>\n    <section aria-labelledby=\"planner\">\n      <h2 id=\"planner\">Study planner</h2>\n      <p>A small project description.</p>\n      <a href=\"contact.html\">Ask about this project</a>\n    </section>\n  </article>\n</main>",
      "challenge": "Complete three pages, add a contact form, test links and headings, and write a README explaining the site.",
      "question": "What makes the capstone HTML accessible?",
      "answer": "Semantic structure, logical headings, descriptive links, useful image alternatives, labelled controls and keyboard-friendly native elements.",
      "unit": 5,
      "minutes": 18
    }
  ]
};
