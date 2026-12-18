window.COURSE = {
  "name": "JavaScript",
  "slug": "javascript",
  "tagline": "Make websites interactive and intelligent.",
  "description": "Learn modern JavaScript from programming fundamentals to DOM updates, events, APIs, asynchronous code and browser storage.",
  "units": [
    "JavaScript foundations",
    "Logic and reusable code",
    "Working with data",
    "The browser and DOM",
    "Modern application patterns"
  ],
  "lessons": [
    {
      "id": 1,
      "title": "JavaScript and the browser",
      "level": "Beginner",
      "summary": "Understand JavaScript's role in a website and run your first script.",
      "concepts": [
        "JavaScript adds behaviour and logic to web pages. The browser provides a JavaScript engine and Web APIs such as the DOM.",
        "Use an external script file and defer when appropriate. The developer console is useful for inspecting values and diagnosing errors."
      ],
      "example": "console.log(\"Hello, JavaScript!\");\nconsole.log(\"The browser can run this code.\");",
      "challenge": "Connect app.js to an HTML document and log a message. Open the browser console to inspect it.",
      "question": "What does JavaScript commonly add to a web page?",
      "answer": "Behaviour and interactivity.",
      "unit": 1,
      "minutes": 12
    },
    {
      "id": 2,
      "title": "Variables and values",
      "level": "Beginner",
      "summary": "Declare variables with const and let and choose descriptive names.",
      "concepts": [
        "Use const when a binding will not be reassigned. Use let when reassignment is needed. Avoid var in modern beginner code.",
        "A const object can still have its properties changed; const prevents rebinding the variable, not all mutation of the object."
      ],
      "example": "const courseName = \"JavaScript\";\nlet completed = 0;\ncompleted += 1;\nconsole.log(courseName, completed);",
      "challenge": "Create variables for a learner, course and lesson count. Update the count and display a sentence.",
      "question": "When should you use const?",
      "answer": "When you do not need to reassign the variable binding.",
      "unit": 1,
      "minutes": 15
    },
    {
      "id": 3,
      "title": "Data types and conversion",
      "level": "Beginner",
      "summary": "Recognise primitive types and convert input values carefully.",
      "concepts": [
        "Primitive types include string, number, boolean, undefined, bigint, symbol and null. Objects include arrays and functions.",
        "Form input values are normally strings, even when they look numeric. Use Number(), String() or Boolean() deliberately and check numeric conversions with Number.isNaN()."
      ],
      "example": "const raw = \"42\";\nconst quantity = Number(raw);\nconsole.log(typeof raw);\nconsole.log(quantity + 8);\nconsole.log(Number.isNaN(quantity));",
      "challenge": "Convert a numeric string, check that conversion succeeded and display a calculation.",
      "question": "What type does a text input's value normally provide?",
      "answer": "A string.",
      "unit": 1,
      "minutes": 18
    },
    {
      "id": 4,
      "title": "Operators and expressions",
      "level": "Beginner",
      "summary": "Use arithmetic, comparison, logical and assignment operators.",
      "concepts": [
        "Arithmetic includes +, -, *, /, %, **. Comparison operators return booleans; strict equality uses === without type coercion.",
        "Logical operators include &&, || and !. Short-circuit evaluation means the second expression may not run when the first determines the result."
      ],
      "example": "const price = 25, quantity = 3;\nconst total = price * quantity;\nconsole.log(total);\nconsole.log(total >= 50 && quantity > 1);",
      "challenge": "Calculate an order total and check whether it qualifies for a delivery threshold.",
      "question": "Which operator checks strict equality?",
      "answer": "The triple equals operator: ===.",
      "unit": 1,
      "minutes": 12
    },
    {
      "id": 5,
      "title": "Strings and template literals",
      "level": "Beginner",
      "summary": "Create, combine, inspect and format text.",
      "concepts": [
        "Strings can use single or double quotes; template literals use backticks and ${...} interpolation.",
        "Methods such as trim(), includes(), slice() and toLowerCase() return useful results. Strings are immutable. Prefer textContent when displaying untrusted text in a page."
      ],
      "example": "const name = \"Mina\";\nconst course = \"HTML\";\nconsole.log(\"Welcome, \" + name + \". You are learning \" + course + \".\");\nconsole.log(\"  WEB \".trim().toLowerCase());",
      "challenge": "Format a welcome message and normalise a search query by trimming spaces and lowercasing it.",
      "question": "Why are template literals useful?",
      "answer": "They support readable interpolation and multi-line strings.",
      "unit": 2,
      "minutes": 15
    },
    {
      "id": 6,
      "title": "Conditions and decisions",
      "level": "Beginner",
      "summary": "Use if, else if, else and switch to choose between actions.",
      "concepts": [
        "if runs when a condition is truthy; else if tests another condition and else provides a fallback.",
        "Use braces and keep branches focused. For complex rules, name intermediate boolean values so the intent is clear."
      ],
      "example": "const score = 78;\nif (score >= 85) console.log(\"Excellent\");\nelse if (score >= 50) console.log(\"Pass\");\nelse console.log(\"Keep practising\");",
      "challenge": "Categorise a temperature as cold, mild or hot. Test values at the boundaries.",
      "question": "What does an else block do?",
      "answer": "It runs when none of the preceding if or else-if conditions matched.",
      "unit": 2,
      "minutes": 18
    },
    {
      "id": 7,
      "title": "Loops and iteration",
      "level": "Beginner",
      "summary": "Repeat work using for, while, for...of and array methods.",
      "concepts": [
        "for is useful when you need a counter. while repeats while a condition is true, so make sure it can stop.",
        "for...of iterates over values in an iterable. forEach calls a function for each item; map and filter are useful for transforming or selecting array data."
      ],
      "example": "const topics = [\"HTML\", \"CSS\", \"JavaScript\"];\nfor (const topic of topics) {\n  console.log(\"Study: \" + topic);\n}",
      "challenge": "Loop through course names and display a numbered list. Add a condition to skip one item.",
      "question": "Why can an endless while loop be a problem?",
      "answer": "Its condition never becomes false and the program can keep running.",
      "unit": 2,
      "minutes": 12
    },
    {
      "id": 8,
      "title": "Functions and reusable logic",
      "level": "Beginner",
      "summary": "Write reusable functions with parameters, return values and clear responsibilities.",
      "concepts": [
        "Parameters receive inputs and return sends a result to the caller. Function declarations, expressions and arrow functions are common forms.",
        "Use default parameters when an argument may be omitted. Keep functions focused on one task and choose names that describe an action."
      ],
      "example": "function calculateTotal(price, quantity = 1) {\n  return price * quantity;\n}\nconsole.log(calculateTotal(12, 4));",
      "challenge": "Write a function that accepts price and quantity, returns the total and uses a default quantity.",
      "question": "How does return differ from console.log?",
      "answer": "return passes a value to the caller; console.log writes a value to the console.",
      "unit": 3,
      "minutes": 15
    },
    {
      "id": 9,
      "title": "Arrays and collection methods",
      "level": "Intermediate",
      "summary": "Store ordered data and transform arrays with common methods.",
      "concepts": [
        "Arrays use zero-based indexes. push adds an item, pop removes the final item and includes checks for a value.",
        "map creates a transformed array; filter keeps matching items; find returns the first match; reduce combines values into a result. Know which methods mutate the original array."
      ],
      "example": "const prices = [12, 18, 25];\nconst withTax = prices.map(price => price * 1.1);\nconst premium = withTax.filter(price => price > 20);\nconsole.log(premium);",
      "challenge": "Create an array of course names, transform them to uppercase and filter names longer than four characters.",
      "question": "Which array method transforms every item into a new array?",
      "answer": "map().",
      "unit": 3,
      "minutes": 18
    },
    {
      "id": 10,
      "title": "Objects and structured data",
      "level": "Intermediate",
      "summary": "Represent related information with objects, properties and methods.",
      "concepts": [
        "Objects store key-value properties. Use dot notation for known property names and bracket notation for dynamic keys.",
        "Destructuring extracts properties. Object.keys(), Object.values() and Object.entries() inspect data. JSON is a text format for exchange, not the same thing as a JavaScript object."
      ],
      "example": "const course = { title: \"CSS\", lessons: 16, published: true };\nconst { title, lessons } = course;\nconsole.log(title + \": \" + lessons + \" lessons\");",
      "challenge": "Create a learner object, destructure two properties and display a sentence.",
      "question": "How do you access a property when its name is stored in a variable?",
      "answer": "Use bracket notation, such as object[propertyName].",
      "unit": 3,
      "minutes": 12
    },
    {
      "id": 11,
      "title": "The DOM and selecting elements",
      "level": "Intermediate",
      "summary": "Select elements and update page content and attributes with JavaScript.",
      "concepts": [
        "The DOM is the browser's object representation of an HTML document. querySelector selects the first match; querySelectorAll returns matching elements.",
        "Use textContent for plain text, classList to manage classes and createElement to build elements. Avoid inserting untrusted strings with innerHTML."
      ],
      "example": "const heading = document.querySelector(\"h1\");\nheading.textContent = \"Welcome to JavaScript\";\nheading.classList.add(\"highlight\");\nconsole.log(heading.textContent);",
      "challenge": "Create a page with a heading and button. Select the heading and change its text when clicked.",
      "question": "Which method selects the first matching element?",
      "answer": "document.querySelector().",
      "unit": 4,
      "minutes": 15
    },
    {
      "id": 12,
      "title": "Events and user interaction",
      "level": "Intermediate",
      "summary": "Respond to clicks, keyboard input and browser events.",
      "concepts": [
        "addEventListener registers a handler. The event object provides information about what happened; target and currentTarget describe different elements.",
        "Use preventDefault only when intentionally stopping the browser's default action. Use semantic controls so keyboard operation works naturally."
      ],
      "example": "const button = document.querySelector(\"button\");\nbutton.addEventListener(\"click\", () => {\n  console.log(\"Button pressed\");\n});",
      "challenge": "Create a button that increases a counter displayed on the page. Update the counter after each click.",
      "question": "What method registers an event handler?",
      "answer": "addEventListener().",
      "unit": 4,
      "minutes": 18
    },
    {
      "id": 13,
      "title": "Forms and input validation",
      "level": "Intermediate",
      "summary": "Read form values, validate them and show helpful feedback.",
      "concepts": [
        "Listen for the form submit event so button clicks and Enter key submissions are handled. FormData reads named controls.",
        "Trim user input, validate values you actually use and display clear feedback. Client-side validation improves usability but must be repeated by a server for security."
      ],
      "example": "const form = document.querySelector(\"form\");\nform.addEventListener(\"submit\", event => {\n  event.preventDefault();\n  const data = new FormData(form);\n  const email = String(data.get(\"email\") || \"\").trim();\n  console.log(email.includes(\"@\") ? \"Email entered\" : \"Check your email\");\n});",
      "challenge": "Build a signup form with name and email fields. Read values using FormData and show a validation message.",
      "question": "Why listen for the form submit event rather than only the button click?",
      "answer": "It handles button activation and keyboard submission such as pressing Enter.",
      "unit": 4,
      "minutes": 12
    },
    {
      "id": 14,
      "title": "Scope, closures and modules",
      "level": "Intermediate",
      "summary": "Understand variable scope and organise code into reusable modules.",
      "concepts": [
        "let and const are block-scoped. A closure lets an inner function retain access to variables in its outer scope.",
        "ES modules use export and import. Add type=\"module\" to a browser script to enable module syntax and explicit sharing between files."
      ],
      "example": "function createCounter() {\n  let count = 0;\n  return () => ++count;\n}\nconst next = createCounter();\nconsole.log(next(), next());",
      "challenge": "Create a counter function that remembers its value between calls. Then export and import a utility function.",
      "question": "What makes the counter example a closure?",
      "answer": "The returned inner function keeps access to the count variable in its outer function.",
      "unit": 5,
      "minutes": 15
    },
    {
      "id": 15,
      "title": "Asynchronous JavaScript and promises",
      "level": "Advanced",
      "summary": "Use promises, async functions and await for work that finishes later.",
      "concepts": [
        "A promise represents a future result and can be pending, fulfilled or rejected. then and catch handle its outcome.",
        "An async function always returns a promise. await makes promise-based code easier to read; use try/catch when an operation can fail."
      ],
      "example": "async function showMessage() {\n  try {\n    const result = await Promise.resolve(\"Data ready\");\n    console.log(result);\n  } catch (error) {\n    console.error(error.message);\n  }\n}\nshowMessage();",
      "challenge": "Simulate an asynchronous result, show a loading message and then display the result or an error.",
      "question": "What does an async function return?",
      "answer": "A Promise.",
      "unit": 5,
      "minutes": 18
    },
    {
      "id": 16,
      "title": "Fetch, APIs, JSON and browser storage",
      "level": "Advanced",
      "summary": "Request data from an API and persist suitable information locally.",
      "concepts": [
        "fetch returns a promise that resolves to a Response. HTTP errors do not automatically reject fetch, so check response.ok before parsing JSON.",
        "localStorage stores strings across sessions. Use JSON.stringify and JSON.parse for data, handle invalid values, and never store passwords, secrets or sensitive information there."
      ],
      "example": "async function loadData() {\n  const response = await fetch(\"https://jsonplaceholder.typicode.com/todos/1\");\n  if (!response.ok) throw new Error(\"HTTP \" + response.status);\n  const item = await response.json();\n  console.log(item.title);\n}\nloadData().catch(error => console.error(error.message));",
      "challenge": "Build a study planner that adds and completes tasks and stores non-sensitive task data in localStorage.",
      "question": "Why must you check response.ok after fetch?",
      "answer": "HTTP error statuses still produce a fulfilled fetch promise.",
      "unit": 5,
      "minutes": 12
    }
  ]
};
