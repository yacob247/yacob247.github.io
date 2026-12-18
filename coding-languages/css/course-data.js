window.COURSE = {
  "name": "CSS",
  "slug": "css",
  "tagline": "Turn structure into thoughtful design.",
  "description": "Learn selectors, typography, colour, the box model, Flexbox, Grid, responsive layouts and polished interactions.",
  "units": [
    "CSS foundations",
    "Visual design essentials",
    "Layout systems",
    "Responsive and interactive design",
    "Projects and polish"
  ],
  "lessons": [
    {
      "id": 1,
      "title": "What CSS does",
      "level": "Beginner",
      "summary": "Understand stylesheets, selectors and the CSS rule structure.",
      "concepts": [
        "A CSS rule has a selector and a declaration block. Each declaration sets a property to a value.",
        "External stylesheets separate presentation from content and can be reused across pages. The cascade determines which declarations apply when rules overlap."
      ],
      "example": "p { color: #334155; font-size: 1rem; }\nh1 { color: #243b70; }",
      "challenge": "Create a stylesheet, link it from an HTML page and style the background, heading and paragraph.",
      "question": "What are the two main parts of a CSS rule?",
      "answer": "A selector and a declaration block.",
      "unit": 1,
      "minutes": 12
    },
    {
      "id": 2,
      "title": "Selectors and combinators",
      "level": "Beginner",
      "summary": "Target page elements with type, class, ID, attribute and relationship selectors.",
      "concepts": [
        "Type selectors target elements such as p and h1. Class selectors begin with a dot; ID selectors begin with #.",
        "Descendant selectors match nested elements; child selectors match direct children. Attribute selectors can target input types. Classes are usually best for reusable styling."
      ],
      "example": ".card { padding: 1.25rem; }\n.card h2 { margin-top: 0; }\nnav > a { text-decoration: none; }\ninput[type=\"email\"] { width: 100%; }",
      "challenge": "Create reusable cards and style a variant with an extra class. Select email fields by their type.",
      "question": "Which selector targets every element with class notice?",
      "answer": "The class selector .notice.",
      "unit": 1,
      "minutes": 15
    },
    {
      "id": 3,
      "title": "The cascade and specificity",
      "level": "Beginner",
      "summary": "Predict which declarations apply and keep specificity manageable.",
      "concepts": [
        "The cascade considers origin, importance, layers, specificity and source order. An ID selector is more specific than a class selector.",
        "Many text properties inherit from parents; layout and box properties generally do not. Avoid unnecessary !important declarations and inspect computed styles in developer tools."
      ],
      "example": "p { color: #334155; }\n.article p { color: #475569; }\n#intro { color: #0f766e; }",
      "challenge": "Create conflicting rules, predict which colour appears, then inspect the browser's computed styles.",
      "question": "Why avoid using IDs for every styling rule?",
      "answer": "ID selectors create high specificity and make styles harder to reuse and override.",
      "unit": 1,
      "minutes": 18
    },
    {
      "id": 4,
      "title": "Colours, units and responsive sizing",
      "level": "Beginner",
      "summary": "Choose colour formats, units and sizing rules for flexible layouts.",
      "concepts": [
        "CSS supports hex, rgb(), hsl() and named colours. px is an absolute CSS pixel; rem relates to the root font size and em to the current font size.",
        "Use min(), max(), clamp(), min-width and max-width to control flexible dimensions. Check text contrast against its background."
      ],
      "example": ".page { width: min(100% - 2rem, 72rem); margin-inline: auto; }\n.card { padding: 1.5rem; border-radius: 1rem; }\n.title { font-size: clamp(2rem, 5vw, 4rem); }",
      "challenge": "Create a centred content container with a maximum width and responsive side spacing.",
      "question": "What does 2rem usually depend on?",
      "answer": "The computed font size of the root html element.",
      "unit": 2,
      "minutes": 12
    },
    {
      "id": 5,
      "title": "Typography and the box model",
      "level": "Beginner",
      "summary": "Create readable text and understand content, padding, borders and margins.",
      "concepts": [
        "Typography combines font family, size, weight, line height and letter spacing. Limit long reading lines with max-width or ch units.",
        "The box model consists of content, padding, border and margin. With border-box, declared width includes padding and border, making sizing predictable."
      ],
      "example": "*, *::before, *::after { box-sizing: border-box; }\nbody { font: 1rem/1.65 system-ui, sans-serif; }\n.prose { max-width: 68ch; }\n.panel { padding: 1.25rem; border: 1px solid #cbd5e1; }",
      "challenge": "Create a readable article style and inspect a card's dimensions in developer tools.",
      "question": "Which box-model property creates space between content and border?",
      "answer": "Padding.",
      "unit": 2,
      "minutes": 15
    },
    {
      "id": 6,
      "title": "Display, normal flow and overflow",
      "level": "Intermediate",
      "summary": "Control how elements participate in layout and handle overflowing content.",
      "concepts": [
        "Block elements start on a new line; inline elements flow within text; inline-block combines inline flow with box sizing behaviour.",
        "display:none removes an element from layout. overflow controls content that does not fit a box. Use scrolling or clipping only when intentional and usable."
      ],
      "example": ".actions { display: flex; gap: .75rem; flex-wrap: wrap; }\n.tag { display: inline-block; padding: .25rem .6rem; }\n.panel { overflow: auto; max-height: 18rem; }",
      "challenge": "Create tags that wrap naturally and a fixed-height panel whose long content can scroll.",
      "question": "How does display:none differ from visibility:hidden?",
      "answer": "display:none removes layout space; visibility:hidden keeps the space.",
      "unit": 3,
      "minutes": 18
    },
    {
      "id": 7,
      "title": "Flexbox layouts",
      "level": "Intermediate",
      "summary": "Arrange items along a row or column with flexible alignment and spacing.",
      "concepts": [
        "display:flex creates a flex context. flex-direction chooses the main axis; justify-content aligns on it and align-items aligns on the cross axis.",
        "Use gap for spacing and flex-wrap when content should move to another line. flex-grow, flex-shrink and flex-basis control how items share space."
      ],
      "example": ".toolbar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }\n.toolbar-actions { display: flex; gap: .5rem; }",
      "challenge": "Build a navigation row with a brand, links and an action button. Make it usable on narrow screens.",
      "question": "Which Flexbox property aligns items along the main axis?",
      "answer": "justify-content.",
      "unit": 3,
      "minutes": 12
    },
    {
      "id": 8,
      "title": "CSS Grid layouts",
      "level": "Intermediate",
      "summary": "Build two-dimensional layouts using columns, rows and flexible tracks.",
      "concepts": [
        "display:grid creates a grid formatting context. grid-template-columns and grid-template-rows define tracks.",
        "fr distributes available space; minmax() sets track limits; repeat() reduces repetition. auto-fit with minmax() helps create adaptive card grids."
      ],
      "example": ".cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: 1rem; }",
      "challenge": "Create a card grid that adapts from several columns to one column without hard-coding device widths.",
      "question": "What does the fr unit represent in CSS Grid?",
      "answer": "A fraction of the available space in the grid container.",
      "unit": 3,
      "minutes": 15
    },
    {
      "id": 9,
      "title": "Positioning and stacking",
      "level": "Intermediate",
      "summary": "Use relative, absolute, fixed and sticky positioning deliberately.",
      "concepts": [
        "relative keeps an element in normal flow while allowing offsets. absolute positions an element against its nearest positioned containing block.",
        "fixed is positioned relative to the viewport; sticky can remain visible after a scroll threshold. z-index controls stacking within relevant stacking contexts."
      ],
      "example": ".card { position: relative; }\n.badge { position: absolute; top: .75rem; right: .75rem; }\n.site-nav { position: sticky; top: 0; z-index: 10; }",
      "challenge": "Add a badge to a card and make navigation sticky. Ensure content is not hidden underneath it.",
      "question": "What commonly establishes a containing block for an absolute child?",
      "answer": "The nearest ancestor that establishes a positioned containing block, often position:relative.",
      "unit": 4,
      "minutes": 18
    },
    {
      "id": 10,
      "title": "Responsive design and media queries",
      "level": "Intermediate",
      "summary": "Adapt content and layouts to available space and user preferences.",
      "concepts": [
        "Use fluid layouts first and add breakpoints where the content stops working. Media queries can respond to viewport size and preferences.",
        "clamp(), min() and max() reduce the need for fixed breakpoints. Respect prefers-reduced-motion and test at narrow, intermediate and wide sizes."
      ],
      "example": ".layout { display: grid; grid-template-columns: 16rem minmax(0, 1fr); gap: 2rem; }\n@media (max-width: 48rem) { .layout { grid-template-columns: 1fr; } }",
      "challenge": "Make a two-column page responsive and test it at 360px, 768px and desktop widths.",
      "question": "When should a media-query breakpoint be added?",
      "answer": "When the content or layout needs it to remain usable.",
      "unit": 4,
      "minutes": 12
    },
    {
      "id": 11,
      "title": "States, pseudo-elements and transitions",
      "level": "Intermediate",
      "summary": "Style keyboard focus, interactive states and small decorative effects.",
      "concepts": [
        "Pseudo-classes such as :hover, :focus-visible, :checked and :disabled match element states. ::before and ::after create generated decoration.",
        "Keep a visible keyboard focus indicator. Use short transitions for clarity and provide reduced-motion alternatives. Essential information must not appear only through animation."
      ],
      "example": "button:focus-visible { outline: 3px solid #8b5cf6; outline-offset: 3px; }\n.card { transition: transform .18s ease; }\n.card:hover { transform: translateY(-3px); }",
      "challenge": "Style default, hover, focus-visible and disabled states for a button. Navigate using only the keyboard.",
      "question": "Why keep a visible focus indicator?",
      "answer": "Keyboard users need to see which interactive element currently has focus.",
      "unit": 5,
      "minutes": 15
    },
    {
      "id": 12,
      "title": "CSS capstone: responsive course website",
      "level": "Advanced",
      "summary": "Combine selectors, typography, layout, design tokens and responsive behaviour.",
      "concepts": [
        "Plan a small design system with reusable colours, spacing and radius values. Use Flexbox for linear groups and Grid for two-dimensional layouts.",
        "Build a navigation bar, hero, course cards, feature section and footer. Check contrast, keyboard focus, narrow screens and reduced-motion behaviour."
      ],
      "example": ":root { --brand: #5142a8; --space: 1rem; --radius: .9rem; }\n.page { width: min(100% - 2rem, 74rem); margin-inline: auto; }\n.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); gap: var(--space); }",
      "challenge": "Complete the landing page and test it at three viewport sizes. Document your reusable CSS tokens.",
      "question": "What demonstrates responsive design in the capstone?",
      "answer": "A fluid layout that reorganises around the available space while preserving readability and usability.",
      "unit": 5,
      "minutes": 18
    }
  ]
};
