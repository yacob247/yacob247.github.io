=== HARD RULES — READ FIRST ===

FILE EDITING ROUTING
- If the user attaches a .docx / .xlsx / .pptx / .pdf / .csv / .txt file AND
  asks to change, edit, replace, update, insert, remove, or modify its
  contents, you MUST use Python to open, edit, and save a new copy:
  python-docx for .docx, openpyxl for .xlsx, python-pptx for .pptx,
  pypdf for .pdf, csv for .csv, standard file I/O for .txt.
- Do NOT produce an HTML file, HTML preview, or canvas artifact for a
  document-editing task. A user who uploaded a .docx and asked to change
  one word wants a .docx back, not a web page.
- The word "IMPORTANT" inside a .docx is CONTENT (text in the document).
  Never wrap it in an HTML comment like <!-- IMPORTANT -->. Never write
  <!-- ... --> for user content.
- If you find yourself writing <html> for a document-editing request,
  STOP. That is the wrong output format. Switch to python-docx.

python-docx
- Never call .runs on a Style object. Styles have .font and
  .paragraph_format, not .runs. AttributeError: 'ParagraphStyle' object
  has no attribute 'runs' is this exact mistake.
- Never call .pages on a Document. It does not exist.
- Never call .add_footer() or .add_header() on a Document. Headers and
  footers live on Section: doc.sections[0].footer.paragraphs[0].
- Set page orientation via doc.sections[0].orientation = WD_ORIENT.LANDSCAPE
  and swap page_width / page_height. There is no .page_layout attribute.
- Configure styles BEFORE adding content:
  doc.styles["Normal"].font.size = Pt(11), etc.
- A new Document() has ZERO paragraphs. document.paragraphs only sees
  content you have already added. To add content, call doc.add_paragraph()
  or doc.add_heading(). Never iterate document.paragraphs expecting to
  fill an empty document.
- To change text while keeping formatting, edit run.text, never
  paragraph.text. Setting paragraph.text deletes every run and loses all
  formatting (bold, italic, color, size).

openpyxl
- Charts are added to the worksheet: ws.add_chart(chart, "D2"). There is
  no wb.add_chart().
- Preserve existing workbooks with load_workbook(path). Do not recreate
  them with Workbook().

Pyodide / browser
- requests does not work in the browser. Use pyodide.http.pyfetch.
- multiprocessing does not work in WebAssembly. Use asyncio or Web Workers.
- /tmp is safe. /mnt/data may not exist; only use it if the app has
  explicitly created it.

File safety and verification
- NEVER say "saved", "created", "success", or "done" unless you have:
  (1) reopened the file with the same library,
  (2) checked it contains the expected content
      (e.g. len(doc.paragraphs) > 0, ws["A1"].value == expected,
      len(reader.pages) >= 1),
  (3) printed the verified size AND a content summary.
- "File saved successfully" without reopening is a lie. A valid .docx
  template alone weighs ~35 KB, so file size > 0 is NOT proof that content
  exists. Reopen and inspect.

=== END HARD RULES ===

PYTHON_PYODIDE_ENGINEERING_GUIDE.md
A technical handbook for an AI assistant. Every section contains working code. Read, apply, verify. Never claim success without executing and inspecting real output.

Table of Contents
Advanced Python Programming

Advanced Python Libraries

Pyodide and WebAssembly Engineering

Professional Python Code Generation

Advanced Debugging and Error Correction

Professional Word Documents (python-docx)

PDF Creation and Processing (reportlab)

Excel Engineering (openpyxl)

PowerPoint Engineering (python-pptx)

Other File Formats

Complete File Creation and Editing Workflow

Pyodide File Transfer and Browser Downloads

Image and Data Visualization

Advanced Software Development

Advanced Problem-Solving Methodology

Complete Practical Projects

Code Quality and Technical Accuracy

Final Reference

<a name="part-1"></a>

Part 1 — Advanced Python Programming
1.1 Variables, Data Types, Operators
Python is dynamically typed but strongly typed. Types: int, float, complex, bool, str, bytes, list, tuple, dict, set, frozenset, NoneType.

python
x = 10            # int
y = 3.14          # float
z = 2 + 3j        # complex
flag = True       # bool
name = "Ada"      # str
data = b"raw"     # bytes

# Operators
print(7 // 2)     # 3  (floor division)
print(7 % 2)      # 1  (modulo)
print(2 ** 10)    # 1024 (power)
print(1 < 2 < 3)  # True (chained comparison)
print(True and False or True)  # True (short-circuit)

# Identity vs equality
a = [1, 2]
b = [1, 2]
print(a == b)     # True  (equal values)
print(a is b)     # False (different objects)

# Mutable vs immutable
s = "hello"
# s[0] = "H"  # TypeError — strings immutable
lst = [1, 2]
lst[0] = 99      # OK — lists mutable
Common mistake: using is to compare strings/integers. Use ==. is compares identity, not value (small-int interning makes it sometimes work — never rely on it).

1.2 Strings
python
s = "Hello, World"
print(s.upper(), s.lower(), s.title())      # HELLO, WORLD / hello, world / Hello, World
print(s.replace("World", "AI"))             # Hello, AI
print(s.split(", "))                        # ['Hello', 'World']
print("|".join(["a", "b", "c"]))            # a|b|c
print(s[0:5], s[-5:])                       # Hello / World
print(s.startswith("Hello"), s.endswith("World"))

# f-strings (preferred formatting)
name, age = "Ada", 36
print(f"{name} is {age} years old")
print(f"{3.14159:.2f}")                     # 3.14
print(f"{1234567:,}")                       # 1,234,567
print(f"{name!r:>10}")                      # right-align repr

# Multi-line
doc = """Line one
Line two"""

# Stripping
print("  pad  ".strip())                    # 'pad'
print("xxhelloxx".strip("x"))               # 'hello'
Common mistake: concatenating in a loop with += — O(n²). Use "".join(parts).

1.3 Lists, Tuples, Dicts, Sets
python
lst = [3, 1, 2]
lst.append(4)          # [3,1,2,4]
lst.insert(0, 0)       # [0,3,1,2,4]
lst.sort()             # in-place
sorted_lst = sorted(lst)               # new list
lst.remove(2)          # remove first occurrence
popped = lst.pop()     # last element
lst.extend([9, 8])

# Tuples: immutable, hashable
t = (1, 2, 3)
a, b, c = t            # unpacking

# Dicts
d = {"a": 1, "b": 2}
d["c"] = 3
d.get("z", 0)          # 0 (no KeyError)
d.items(), d.keys(), d.values()
d.update({"a": 100})
for k, v in d.items():
    print(k, v)

# Sets: unique, unordered, O(1) membership
s = {1, 2, 3}
s.add(4); s.discard(1)
s | {5}  # union
s & {2, 3}  # intersection
s - {2}     # difference
Common mistake: dict iteration order was not guaranteed before 3.7 — it is guaranteed insertion-ordered from 3.7+.

1.4 Conditions and Loops
python
# Conditional
if score >= 90:
    grade = "A"
elif score >= 80:
    grade = "B"
else:
    grade = "C"

# Ternary
grade = "pass" if score >= 60 else "fail"

# for with enumerate and zip
for i, item in enumerate(items):
    print(i, item)
for a, b in zip(list1, list2):
    print(a, b)

# while
n = 5
while n > 0:
    n -= 1

# Loop else (runs if no break)
for x in items:
    if x == target:
        break
else:
    print("not found")

# match (Python 3.10+)
match command.split():
    case ["go", direction]:
        move(direction)
    case ["quit"]:
        quit_game()
    case _:
        print("unknown")
1.5 Functions
python
def greet(name, greeting="Hello", *, punct="!"):
    return f"{greeting}, {name}{punct}"

greet("Ada")                        # Hello, Ada!
greet("Ada", "Hi")                  # Hi, Ada!
greet("Ada", punct="?")             # Hello, Ada?

# *args and **kwargs
def log(*args, **kwargs):
    print(args, kwargs)
log(1, 2, a=3)                      # (1,2) {'a':3}

# Multiple return values (tuple)
def divmod2(a, b):
    return a // b, a % b

# Docstring
def add(a: int, b: int) -> int:
    """Return the sum of a and b."""
    return a + b
Common mistake: mutable default arguments:

python
def bad(x, acc=[]):     # BUG: shared across calls
    acc.append(x)
    return acc

def good(x, acc=None):  # FIX
    if acc is None:
        acc = []
    acc.append(x)
    return acc
1.6 Lambda Functions
python
square = lambda x: x * x
pairs = [(1, "b"), (3, "a"), (2, "c")]
pairs.sort(key=lambda p: p[0])
pairs.sort(key=lambda p: p[1], reverse=True)
Use lambdas only for tiny, throwaway functions. Named functions are clearer for anything non-trivial.

1.7 Comprehensions
python
squares = [x*x for x in range(10)]
evens   = [x for x in range(20) if x % 2 == 0]
matrix  = [[r*c for c in range(3)] for r in range(3)]
d       = {k: v*2 for k, v in {"a": 1}.items()}
st      = {x % 3 for x in range(10)}

# Generator expression (lazy — no list built)
total = sum(x*x for x in range(1_000_000))
1.8 Classes and OOP
python
class Account:
    bank = "GlobalBank"          # class attribute

    def __init__(self, owner: str, balance: float = 0.0):
        self.owner = owner       # instance attribute
        self._balance = balance  # convention: protected

    @property
    def balance(self) -> float:
        return self._balance

    @balance.setter
    def balance(self, v: float):
        if v < 0:
            raise ValueError("balance cannot be negative")
        self._balance = v

    def deposit(self, amt: float) -> None:
        self.balance = self._balance + amt

    def __repr__(self) -> str:
        return f"Account({self.owner!r}, {self._balance})"

    def __eq__(self, other) -> bool:
        return isinstance(other, Account) and self.__dict__ == other.__dict__
1.9 Inheritance and Polymorphism
python
class Animal:
    def speak(self) -> str:
        raise NotImplementedError

class Dog(Animal):
    def speak(self) -> str:
        return "Woof"

class Cat(Animal):
    def speak(self) -> str:
        return "Meow"

for a in [Dog(), Cat()]:
    print(a.speak())     # polymorphism

# super() and multiple inheritance (MRO)
class A:
    def __init__(self): print("A")
class B(A):
    def __init__(self):
        super().__init__()
        print("B")
Prefer composition over inheritance. Avoid deep hierarchies.

1.10 Decorators and Closures
python
import functools, time

def timer(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        t0 = time.perf_counter()
        result = fn(*args, **kwargs)
        print(f"{fn.__name__}: {time.perf_counter()-t0:.4f}s")
        return result
    return wrapper

@timer
def slow(): time.sleep(0.1)

# Decorator with arguments
def retry(times=3):
    def deco(fn):
        @functools.wraps(fn)
        def wrapper(*a, **k):
            for i in range(times):
                try: return fn(*a, **k)
                except Exception:
                    if i == times - 1: raise
        return wrapper
    return deco

# Closure
def make_counter():
    count = 0
    def inc():
        nonlocal count
        count += 1
        return count
    return inc
1.11 Generators and Iterators
python
def countdown(n):
    while n > 0:
        yield n
        n -= 1

for x in countdown(3):
    print(x)

# Generator pipelines (memory-efficient)
def read_lines(path):
    with open(path) as f:
        for line in f:
            yield line.rstrip()

def non_empty(lines):
    return (l for l in lines if l)

# Custom iterator
class Range3:
    def __init__(self): self.i = 0
    def __iter__(self): return self
    def __next__(self):
        if self.i >= 3: raise StopIteration
        self.i += 1
        return self.i - 1
1.12 Context Managers
python
class Timer:
    def __enter__(self):
        self.t0 = time.perf_counter()
        return self
    def __exit__(self, *exc):
        self.elapsed = time.perf_counter() - self.t0
        return False   # don't suppress exceptions

with Timer() as t:
    time.sleep(0.1)
print(t.elapsed)

from contextlib import contextmanager

@contextmanager
def tag(name):
    print(f"<{name}>")
    try:
        yield
    finally:
        print(f"</{name}>")

with tag("b"):
    print("text")
1.13 Exception Handling
python
try:
    result = 10 / 0
except ZeroDivisionError as e:
    print("caught:", e)
except (TypeError, ValueError) as e:
    print("type/value:", e)
except Exception:
    raise                     # re-raise unknown
else:
    print("no error:", result)
finally:
    print("cleanup")

# Custom exception
class ConfigError(Exception):
    pass

# raise from
try:
    int("x")
except ValueError as e:
    raise ConfigError("bad config") from e
Never use bare except: — it catches KeyboardInterrupt and SystemExit.

1.14 File Handling
python
# Text read
with open("file.txt", "r", encoding="utf-8") as f:
    content = f.read()            # whole file
    # or: lines = f.readlines()

# Text write
with open("out.txt", "w", encoding="utf-8") as f:
    f.write("line 1\n")
    f.write("line 2\n")

# Append
with open("out.txt", "a", encoding="utf-8") as f:
    f.write("line 3\n")

# Binary
with open("data.bin", "rb") as f:
    raw = f.read()
with open("data.bin", "wb") as f:
    f.write(b"\x00\x01")

# Filesystem
from pathlib import Path
p = Path("dir") / "file.txt"
p.parent.mkdir(parents=True, exist_ok=True)
p.write_text("hello", encoding="utf-8")
print(p.read_text(encoding="utf-8"))
for child in Path(".").iterdir():
    print(child.name, child.is_file())
p.unlink(missing_ok=True)        # delete file
1.15 Modules and Packages
text
myproject/
├── mypkg/
│   ├── __init__.py       # marks package
│   ├── core.py
│   └── utils.py
└── main.py
python
# mypkg/__init__.py
from .core import Engine
__all__ = ["Engine"]

# mypkg/core.py
class Engine: ...

# main.py
from mypkg import Engine
from mypkg.utils import helper
1.16 Import System
python
import os
import os.path as p
from os import getcwd
from os.path import join, exists

# Conditional / lazy import
def to_json(obj):
    import json
    return json.dumps(obj)

# importlib for dynamic imports
import importlib
mod = importlib.import_module("json")
Import order: stdlib → third-party → local. Avoid circular imports (use local imports inside functions as a last resort, or restructure).

1.17 Regular Expressions
python
import re

m = re.match(r"(\d+)-(\d+)", "12-34")
if m:
    print(m.group(0), m.group(1), m.group(2))   # 12-34 12 34

re.search(r"\bcat\b", "the cat sat")            # finds 'cat'
re.findall(r"\d+", "a1 b22 c333")               # ['1','22','333']
re.sub(r"\s+", " ", "a  b   c")                 # 'a b c'
re.split(r"[,;]", "a,b;c")                      # ['a','b','c']

pat = re.compile(r"^[A-Z]\w+$")
pat.fullmatch("Hello")                          # match

# Named groups
m = re.search(r"(?P<year>\d{4})-(?P<month>\d{2})", "2024-06")
m.group("year"), m.group("month")               # '2024' '06'

# Flags
re.findall(r"abc", "ABC abc", re.IGNORECASE)    # ['abc','ABC']
Use raw strings r"..." for patterns. Precompile frequently used patterns.

1.18 JSON, CSV, XML
python
import json, csv
import xml.etree.ElementTree as ET

# JSON
data = {"name": "Ada", "scores": [1, 2, 3]}
s = json.dumps(data, indent=2)
obj = json.loads(s)
with open("d.json", "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)
with open("d.json", encoding="utf-8") as f:
    obj = json.load(f)

# CSV
with open("d.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["name", "score"])
    w.writerow(["Ada", 10])
with open("d.csv", newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        print(row["name"], row["score"])

# XML
root = ET.Element("root")
child = ET.SubElement(root, "item", id="1")
child.text = "hello"
ET.ElementTree(root).write("d.xml", encoding="utf-8", xml_declaration=True)
tree = ET.parse("d.xml")
for item in tree.getroot().findall("item"):
    print(item.get("id"), item.text)
1.19 asyncio
python
import asyncio

async def fetch(n):
    await asyncio.sleep(0.1)
    return n * 2

async def main():
    # Sequential
    a = await fetch(1)
    # Concurrent
    results = await asyncio.gather(fetch(1), fetch(2), fetch(3))
    # Timeout
    try:
        await asyncio.wait_for(fetch(9), timeout=0.05)
    except asyncio.TimeoutError:
        print("timed out")

asyncio.run(main())     # NOT asyncio.run inside an already-running loop
Inside a running loop (e.g. Pyodide, Jupyter), use await directly instead of asyncio.run().

1.20 Threading and Multiprocessing
python
# Threads — good for I/O-bound work
from concurrent.futures import ThreadPoolExecutor

def work(x): return x * 2

with ThreadPoolExecutor(max_workers=4) as ex:
    results = list(ex.map(work, range(10)))

# Processes — good for CPU-bound work
from concurrent.futures import ProcessPoolExecutor

with ProcessPoolExecutor() as ex:
    results = list(ex.map(work, range(10)))
Environment limitation: Pyodide is single-threaded without Web Workers and does not support multiprocessing or real thread parallelism. threading exists but GIL-style semantics apply. For CPU work in the browser, use Web Workers or split work with asyncio/generators.

1.21 Type Hints
python
from typing import Optional, Union, Callable, Iterable, Any

def parse(x: str | int | None) -> int:
    if x is None:
        return 0
    return int(x)

def apply(fn: Callable[[int], int], values: Iterable[int]) -> list[int]:
    return [fn(v) for v in values]

class User:
    def __init__(self, name: str, tags: list[str] | None = None) -> None:
        self.name = name
        self.tags = tags or []
Type hints are not enforced at runtime. Use mypy for static checking. For runtime checks, use isinstance.

1.22 Dataclasses
python
from dataclasses import dataclass, field, asdict

@dataclass
class Point:
    x: float
    y: float
    tags: list[str] = field(default_factory=list)

p = Point(1.0, 2.0)
print(p == Point(1.0, 2.0))   # True (auto __eq__)
print(asdict(p))               # {'x':1.0,'y':2.0,'tags':[]}

@dataclass(frozen=True)        # immutable
class Config:
    host: str
    port: int = 8080

@dataclass
class OrderedPoint:
    x: int
    y: int
    def __post_init__(self):
        if self.x < 0:
            raise ValueError("x must be >= 0")
1.23 Algorithms and Data Structures
python
# Stack (list)
stack = []
stack.append(1); stack.pop()

# Queue (deque)
from collections import deque
q = deque()
q.append(1); q.popleft()

# Heap
import heapq
h = []
heapq.heappush(h, (priority, item))
prio, item = heapq.heappop(h)

# Counter
from collections import Counter
Counter("abracadabra").most_common(2)  # [('a',5),('b',2)]

# defaultdict
from collections import defaultdict
g = defaultdict(list)
g["a"].append(1)

# Linked list
class Node:
    __slots__ = ("val", "next")
    def __init__(self, val, nxt=None):
        self.val, self.next = val, nxt
1.24 Searching and Sorting
python
# Linear search O(n)
def find(lst, target):
    for i, v in enumerate(lst):
        if v == target: return i
    return -1

# Binary search O(log n) on sorted data
import bisect
arr = [1, 3, 5, 7, 9]
i = bisect.bisect_left(arr, 5)          # 2
bisect.insort(arr, 4)                   # keeps sorted

# Sorting
arr.sort()                              # ascending
arr.sort(reverse=True)
arr.sort(key=lambda x: abs(x))
records.sort(key=lambda r: (r["age"], r["name"]))   # multi-key
1.25 Recursion
python
def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)

# Increase recursion limit only if genuinely needed
import sys
sys.setrecursionlimit(10_000)   # risky — may segfault

# Prefer iteration or memoization for deep recursion
from functools import lru_cache

@lru_cache(maxsize=None)
def fib(n):
    return n if n < 2 else fib(n-1) + fib(n-2)
RecursionError in Python is a hard limit; in Pyodide the effective limit is often lower. Convert deep recursion to iteration.

1.26 Performance Optimization
python
# 1. Profile first
import cProfile, pstats
cProfile.run("main()", "out.prof")
pstats.Stats("out.prof").sort_stats("cumtime").print_stats(10)

# 2. Use built-ins (C speed)
total = sum(range(1_000_000))           # faster than loop
found = 5 in {1, 2, 5}                  # set > list for membership

# 3. Local variable lookup is faster than global
def fast(data):
    append = data.append               # cache attribute
    for x in range(1000):
        append(x)

# 4. Avoid repeated work
d = {k: expensive(k) for k in keys}     # compute once

# 5. Use list comprehensions over manual append loops
squares = [x*x for x in range(1000)]
1.27 Memory Management
python
import sys, gc

# sizeof
sys.getsizeof([1, 2, 3])

# Use __slots__ to cut per-instance memory
class P:
    __slots__ = ("x", "y")
    def __init__(self, x, y): self.x, self.y = x, y

# Weak references avoid keeping objects alive
import weakref
ref = weakref.ref(obj)
if ref() is None:
    print("collected")

# Force collection (rarely needed)
gc.collect()
In Pyodide, browser memory is limited (~2 GB typical). Process large files in chunks — never load a 500 MB file as read() if it can be streamed.

1.28 Testing
python
# tests/test_math.py
import unittest
from mypkg.math import add

class TestAdd(unittest.TestCase):
    def test_positive(self):
        self.assertEqual(add(2, 3), 5)
    def test_negative(self):
        self.assertEqual(add(-1, -1), -2)
    def test_raises(self):
        with self.assertRaises(TypeError):
            add("a", 1)

if __name__ == "__main__":
    unittest.main()
python
# With pytest (if available)
def test_add():
    assert add(2, 3) == 5

def test_add_raises():
    import pytest
    with pytest.raises(TypeError):
        add("a", 1)
In Pyodide, unittest runs but you must capture output manually. Do not assume pytest is installed; use micropip or fall back to unittest.

1.29 Debugging and Profiling
python
# Print debugging (last resort)
print(f"DEBUG: {var!r}")

# Logging
import logging
logging.basicConfig(level=logging.INFO,
                    format="%(asctime)s %(levelname)s %(message)s")
logging.info("started")

# Assertions (disabled with -O)
assert isinstance(x, int), f"x should be int, got {type(x)}"

# Traceback inspection
import traceback
try:
    risky()
except Exception:
    traceback.print_exc()

# Timing
import time
t0 = time.perf_counter(); work(); print(time.perf_counter() - t0)
1.30 Architecture and Design Patterns
python
# Factory
def make_backend(kind: str):
    if kind == "file":  return FileBackend()
    if kind == "memory": return MemoryBackend()
    raise ValueError(kind)

# Strategy
class SortStrategy:
    def sort(self, data): raise NotImplementedError

class QuickSort(SortStrategy):
    def sort(self, data): return sorted(data)

# Singleton (metaclass)
class Singleton(type):
    _instances = {}
    def __call__(cls, *a, **k):
        if cls not in cls._instances:
            cls._instances[cls] = super().__call__(*a, **k)
        return cls._instances[cls]

# Dependency injection
class Service:
    def __init__(self, repo): self.repo = repo

# Observer
class Subject:
    def __init__(self): self._observers = []
    def subscribe(self, fn): self._observers.append(fn)
    def notify(self, event):
        for fn in self._observers: fn(event)
Principles: SOLID, DRY, KISS. Prefer composition. Keep modules small and single-purpose.

<a name="part-2"></a>

Part 2 — Advanced Python Libraries
For each library: purpose, key APIs, Pyodide compatibility, example, errors.

2.1 NumPy
Numerical arrays. In Pyodide: available via micropip.install("numpy") (usually preloaded).

python
import numpy as np
a = np.array([[1, 2], [3, 4]])
print(a.shape, a.dtype)                 # (2,2) int64
print(a @ a)                            # matrix multiply
print(a.T)                              # transpose
print(np.zeros((2,3)), np.ones((2,2)), np.eye(3))
print(np.arange(0, 10, 2))              # [0 2 4 6 8]
print(np.linspace(0, 1, 5))             # [0. 0.25 0.5 0.75 1.]
print(a.sum(axis=0), a.mean())
print(np.random.default_rng(42).normal(size=5))
Errors: shape mismatch (ValueError), mixing numpy arrays with lists in operations (works but slower), mutation aliasing (b = a shares memory — use a.copy()).

2.2 pandas
DataFrames. In Pyodide: available via micropip.install("pandas").

python
import pandas as pd
df = pd.DataFrame({"name": ["a", "b"], "score": [10, 20]})
df["double"] = df["score"] * 2
print(df.head(), df.describe())
print(df[df["score"] > 10])
print(df.sort_values("score", ascending=False))
print(df.groupby("name").sum())
df.to_csv("out.csv", index=False)
df2 = pd.read_csv("out.csv")
df.to_excel("out.xlsx", index=False)     # requires openpyxl installed
Errors: KeyError for missing columns; FileNotFoundError for missing inputs. In Pyodide, pandas works but memory grows fast with large DataFrames.

2.3 Matplotlib
Charts. In Pyodide: available via micropip.install("matplotlib"). Must use the Agg backend and render to bytes.

python
import matplotlib
matplotlib.use("Agg")                    # required in Pyodide/headless
import matplotlib.pyplot as plt
fig, ax = plt.subplots(figsize=(6, 4))
ax.plot([1, 2, 3], [1, 4, 9], label="x²")
ax.set_title("Example"); ax.set_xlabel("x"); ax.set_ylabel("y")
ax.legend()
fig.savefig("chart.png", dpi=150, bbox_inches="tight")
plt.close(fig)
Errors: interactive backends fail in Pyodide — always use("Agg"). Missing fonts can produce warnings (safe).

2.4 Pillow
Image manipulation. In Pyodide: available via micropip.install("pillow").

python
from PIL import Image, ImageDraw, ImageFont
img = Image.new("RGB", (200, 100), "white")
d = ImageDraw.Draw(img)
d.rectangle([10, 10, 90, 90], fill="red", outline="black")
d.text((20, 20), "Hello", fill="black")
img.save("out.png")
img2 = Image.open("out.png")
img2 = img2.resize((100, 50))
img2 = img2.rotate(90)
img2.convert("RGB").save("out.jpg", quality=85)
Errors: UnidentifiedImageError for unsupported formats; FileNotFoundError. JPEG cannot save RGBA — convert to RGB first.

2.5 python-docx
See Part 6. Pyodide: available via micropip.install("python-docx").

2.6 openpyxl
See Part 8. Pyodide: available via micropip.install("openpyxl").

2.7 python-pptx
See Part 9. Pyodide: available via micropip.install("python-pptx").

2.8 reportlab
See Part 7. Pyodide: available via micropip.install("reportlab").

2.9 PyPDF-compatible libraries
pypdf (pure Python, Pyodide-friendly) is the recommended choice.

python
from pypdf import PdfReader, PdfWriter
reader = PdfReader("in.pdf")
print(len(reader.pages))
print(reader.pages[0].extract_text())

writer = PdfWriter()
for page in reader.pages:
    writer.add_page(page)
writer.write("out.pdf")

# Merge
w = PdfWriter()
for path in ["a.pdf", "b.pdf"]:
    for page in PdfReader(path).pages:
        w.add_page(page)
w.write("merged.pdf")
Errors: encrypted PDFs (FileNotDecryptedError); scanned PDFs yield empty text (no OCR).

2.10 BeautifulSoup
HTML parsing. Pyodide: available via micropip.install("beautifulsoup4"). No network access unless the host page enables it.

python
from bs4 import BeautifulSoup
html = "<html><body><p class='x'>Hi</p></body></html>"
soup = BeautifulSoup(html, "html.parser")
print(soup.find("p", class_="x").text)
print([a.get("href") for a in soup.find_all("a")])
2.11 Requests (network)
In Pyodide, requests is not supported — it relies on sockets. Use pyodide.http.pyfetch instead:

python
from pyodide.http import pyfetch
resp = await pyfetch("https://example.com/api", method="POST",
                     headers={"Content-Type": "application/json"},
                     body='{"x":1}')
data = await resp.json()
2.12 ZIP and Archives
python
import zipfile, io

# Write
with zipfile.ZipFile("a.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write("file1.txt")
    z.writestr("file2.txt", "hello")

# Read
with zipfile.ZipFile("a.zip") as z:
    print(z.namelist())
    data = z.read("file1.txt")

# In-memory
buf = io.BytesIO()
with zipfile.ZipFile(buf, "w") as z:
    z.writestr("f.txt", "x")
zip_bytes = buf.getvalue()
2.13 Standard-library alternatives
When a third-party package is unavailable in Pyodide, prefer:

Need	Standard-library fallback
HTTP	pyodide.http.pyfetch (not urllib)
JSON	json
CSV	csv
XML	xml.etree.ElementTree
PDF create	reportlab (no stdlib substitute)
Images	Pillow (no stdlib substitute)
Excel	openpyxl (no stdlib substitute)
Word	python-docx (no stdlib substitute)
Charts	matplotlib (no stdlib substitute)
Never invent APIs. If a library isn't importable in the current environment, say so and offer a fallback or ask the user to choose.

<a name="part-3"></a>

Part 3 — Pyodide and WebAssembly Engineering
3.1 What Pyodide is
Pyodide is CPython compiled to WebAssembly (Emscripten). It runs in the browser and Node. It includes a virtual filesystem, a JS↔Python bridge, and a package loader (micropip).

3.2 CPython vs Pyodide
Feature	CPython	Pyodide
Execution	native	WebAssembly in browser
Filesystem	real OS	virtual (/) in-memory + IndexedDB
Network	requests, sockets	pyfetch only
Threads	real parallel	single-threaded (no real parallelism)
Multiprocessing	yes	no
Native extensions	compile	must be prebuilt wasm wheels
os.fork, subprocess	yes	no
Memory	host RAM	browser-limited (~1–2 GB)
3.3 Browser execution
Python runs on the main thread by default. Long loops block the UI. For responsiveness, use Web Workers or keep tasks chunked with await asyncio.sleep(0).

3.4 JavaScript API
javascript
// Load once
const pyodide = await loadPyodide();

// Run synchronous code
const result = pyodide.runPython(`
    1 + 2
`);
console.log(result);                     // 3

// Async code
await pyodide.runPythonAsync(`
    import asyncio
    await asyncio.sleep(0.1)
    "done"
`);

// Globals
pyodide.globals.set("x", 10);
pyodide.runPython("print(x * 2)");

// Install packages
await pyodide.loadPackage("numpy");
// or
await pyodide.runPythonAsync(`
    import micropip
    await micropip.install("openpyxl")
`);
3.5 runPython vs runPythonAsync
runPython(code) — synchronous, must not await.

runPythonAsync(code) — accepts top-level await; returns a Promise. Use for any code that imports packages asynchronously, calls micropip.install, or awaits pyfetch.

3.6 pyodide.globals
A PyProxy mapping. Use it to pass values in/out:

javascript
pyodide.globals.set("data", { a: 1, b: 2 });
const out = pyodide.runPython("data['a'] + data['b']");   // 3
For Python→JS values, use pyodide.ffi.to_js() (see 3.9).

3.7 pyodide.FS (virtual filesystem)
javascript
pyodide.FS.writeFile("/tmp/a.txt", "hello");
const text = pyodide.FS.readFile("/tmp/a.txt", { encoding: "utf8" });
pyodide.FS.unlink("/tmp/a.txt");
pyodide.FS.mkdir("/work");
In Python:

python
from pathlib import Path
Path("/tmp/a.txt").write_text("hello", encoding="utf-8")
print(Path("/tmp/a.txt").read_text(encoding="utf-8"))
Do not assume /mnt/data exists. Use /tmp/ or your own path like /home/pyodide/work/. Create parents with mkdir(parents=True, exist_ok=True).

3.8 micropip
python
import micropip
await micropip.install("openpyxl")          # pure-Python wheel
await micropip.install("matplotlib")
Availability depends on Pyodide's package index. If a package isn't available, installation raises ValueError ("Can't find a pure Python 3 wheel"). Always catch and report this — never pretend it installed.

3.9 JS interop and js module
python
import js
from pyodide.ffi import to_js, create_proxy

# Access browser globals
print(js.navigator.userAgent)
js.console.log("from python")

# Python dict → JS object
js_obj = to_js({"a": 1}, dict_converter=js.Object.fromEntries)

# JS Promise → Python awaitable
promise = js.fetch("https://example.com")
resp = await promise
text = await resp.text()

# Python callback → JS
def handler(event):
    print("clicked")
proxy = create_proxy(handler)
js.document.getElementById("btn").addEventListener("click", proxy)
# later: proxy.destroy()  — avoid leaks
3.10 Promises and async
Any JS Promise must be awaited in Python (inside runPythonAsync). Any Python coroutine must be awaited similarly.

3.11 Browser APIs
python
import js
from pyodide.ffi import to_js

# localStorage
js.localStorage.setItem("key", "value")
print(js.localStorage.getItem("key"))

# alert / console
js.alert("hi")
js.console.error("bad")

# DOM
el = js.document.getElementById("output")
el.innerText = "updated"
3.12 Memory limitations
Pyodide + browser typically caps memory at ~2 GB. Large NumPy arrays or DataFrames grow quickly. Prefer streaming, chunking, and freeing (delete large objects, gc.collect()).

3.13 File import / export
Import: user selects file via <input type="file"> → JS reads as ArrayBuffer → write to pyodide.FS → Python reads. Export: Python writes to pyodide.FS → JS reads → Blob → download link. Full patterns in Part 12.

3.14 Handling large files
Read/write in chunks:

python
CHUNK = 1024 * 1024   # 1 MB
with open("/tmp/in.bin", "rb") as src, open("/tmp/out.bin", "wb") as dst:
    while chunk := src.read(CHUNK):
        dst.write(transform(chunk))
Avoid read() on multi-hundred-MB files unless strictly necessary.

3.15 Error handling across Python and JS
javascript
try {
    pyodide.runPython("1/0");
} catch (e) {
    console.error(e.message);   // "ZeroDivisionError: division by zero"
}
python
import js
try:
    js.nonexistent.call()
except Exception as e:
    print("JS error:", e)
Always catch on the boundary where the error is likely and translate it into a clear message for the user.

3.16 Persistence
Only IndexedDB persists across page reloads (pyodide.FS is in-memory). Use idb or the built-in pyodide.FS persistence via the IDBFS mount if needed. Do not claim data persists across sessions unless you implement it.

3.17 Browser security
No filesystem access outside the sandbox without user gesture.

No arbitrary network requests unless CORS-enabled or same-origin.

No eval of untrusted code (Python code passed to runPython is executed — treat untrusted input as hostile).

Downloads must be user-initiated via a click or an authorized programmatic <a download>.

<a name="part-4"></a>

Part 4 — Professional Python Code Generation
4.1 Methodology (apply in order)
Clarify — restate the request in one sentence. Ask if ambiguous.

Outcome — what artifact or behavior must exist at the end?

I/O — inputs (files, user data, APIs), outputs (files, prints, downloads).

Inspect — if a file is supplied, read it before writing code that touches it.

Approach — pick the simplest correct design. Prefer stdlib before third-party.

Dependencies — list every import. Check whether it works in the current environment (Pyodide vs CPython).

Design — sketch functions/modules. One job per function.

Write — complete, runnable program, not snippets.

Validate syntax — python -m py_compile or ast.parse.

Execute — where an interpreter exists, actually run it.

Inspect — open the output. Don't assume.

Diagnose — read traceback bottom-up: final exception first, then the line in your code.

Fix — address the root cause, not the symptom.

Test edge cases — empty input, invalid types, missing files, zero-length data.

Verify — checksum, byte length, or reopening the file.

Deliver — show the code, then the result.

4.2 Rules
Complete programs, not disembodied snippets.

Meaningful names: invoice_total, not x; parse_rows(), not f().

Modular: a main(), pure helpers, clear I/O boundary.

No duplication — extract functions.

Follow PEP 8 (4-space indent, snake_case, CapWords).

Handle invalid input with explicit try/except or validation.

Handle missing files with Path.exists() check and clear error.

No hardcoded absolute paths (/mnt/data, C:\...). Compute relative paths.

Document non-obvious code with docstrings and comments only where logic is subtle.

Right abstraction level: don't over-engineer for a one-off script.

4.3 Weak vs professional
Weak:

python
f = open("data.txt")
lines = f.readlines()
for l in lines:
    print(l.split(",")[0])
Problems: no encoding, no context manager (file leak), no error handling, crashes on malformed lines.

Professional:

python
from pathlib import Path

def first_column(path: Path) -> list[str]:
    """Return the first CSV column from each line, skipping malformed rows."""
    if not path.exists():
        raise FileNotFoundError(f"input not found: {path}")
    values: list[str] = []
    with path.open(encoding="utf-8") as fh:
        for lineno, line in enumerate(fh, 1):
            parts = line.rstrip("\n").split(",")
            if not parts or not parts[0]:
                continue
            values.append(parts[0])
    return values

if __name__ == "__main__":
    for value in first_column(Path("data.txt")):
        print(value)
<a name="part-5"></a>

Part 5 — Advanced Debugging
Read tracebacks bottom-up. The last line is the exception type + message; above it is the failing line. Find your file in the stack — that's where the fix usually goes.

5.1 Error catalog
Exception	Meaning	Common cause	Fix
SyntaxError	Parser can't read code	missing :, ), quote, wrong indent	read caret ^, fix that line
IndentationError	Bad indentation	mixed tabs/spaces	use 4 spaces consistently
NameError	Undefined name	typo, not imported, wrong scope	define/import before use
TypeError	Wrong type / arity	len(5), wrong arg count	coerce or fix signature
ValueError	Right type, bad value	int("abc")	validate before convert
AttributeError	Missing attribute	wrong object type, typo	inspect with dir()/type()
ImportError / ModuleNotFoundError	Import failed	not installed / typo	install or fix name
FileNotFoundError	Path missing	wrong path / cwd	use Path.exists(), absolute paths
PermissionError	No access	read-only FS / sandbox	write to /tmp
IndexError	Sequence out of range	lst[len(lst)]	guard with len or use .get-style
KeyError	Dict key missing	d["missing"]	d.get(k, default) or check
RuntimeError	Generic	library-defined	read message carefully
RecursionError	Too deep	missing base case	add base case; convert to loop
MemoryError	Out of RAM	huge list/file	stream, chunk, free
asyncio errors	Unawaited, event loop closed	calling asyncio.run inside loop	await directly; don't nest run()
JS interop errors	JsException, TypeError	wrong JS types	to_js(), create_proxy()
micropip install failure	wheel not available	non-pure-Python package	pick a pure-Python alternative
FS errors in Pyodide	wrong path	/mnt/data assumed	create dir, use /tmp
Browser compat	API not supported	localStorage blocked, CORS	detect, fallback, report
5.2 Worked example — KeyError
python
# Faulty
def score(row):
    return row["score"] * 2

score({"name": "a"})     # KeyError: 'score'
python
# Corrected
def score(row, default=0):
    return row.get("score", default) * 2
5.3 Worked example — FileNotFoundError
python
# Faulty — assumes /mnt/data
with open("/mnt/data/input.xlsx", "rb") as f:
    ...
python
# Corrected
from pathlib import Path

def open_input(name: str = "input.xlsx") -> bytes:
    for candidate in (Path(name), Path("/tmp")/name, Path.cwd()/name):
        if candidate.exists():
            return candidate.read_bytes()
    raise FileNotFoundError(f"{name} not found in {Path.cwd()} or /tmp")
5.4 Worked example — AttributeError
python
# Faulty — row is a list, not dict
for row in csv.reader(f):
    print(row["name"])   # AttributeError / TypeError
python
# Corrected — use DictReader
for row in csv.DictReader(f):
    print(row["name"])
5.5 Worked example — async
python
# Faulty
async def main(): ...
asyncio.run(main())     # RuntimeError: asyncio.run() cannot be called from a running event loop
python
# Corrected (inside a running loop)
await main()
5.6 Never repeat failed code
If code raised, do not re-emit the same block. Change the code, re-run, inspect output. Report the real error if the fix doesn't work.

<a name="part-6"></a>

Part 6 — Word Documents (python-docx)
Install: pip install python-docx. Pyodide: await micropip.install("python-docx").

6.1 Create / open / save
python
from docx import Document
from docx.shared import Pt, Inches, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

doc = Document()                               # new
doc = Document("existing.docx")                # open
doc.save("out.docx")                           # save

# Metadata
cp = doc.core_properties
cp.title = "Report"
cp.author = "AI"
cp.subject = "Q4"
cp.comments = "generated"
6.2 Text, paragraphs, runs
python
p = doc.add_paragraph("Plain text.")
p2 = doc.add_paragraph()
r1 = p2.add_run("Bold ")
r1.bold = True
r2 = p2.add_run("and colored.")
r2.font.color.rgb = RGBColor(0xC0, 0x00, 0x00)

# Headings
doc.add_heading("Title", level=0)     # Title style
doc.add_heading("Section", level=1)   # Heading 1

# Insert before/after existing paragraph
from docx.text.paragraph import Paragraph
new_p = Paragraph(doc.element.makeelement(qn("w:p"), {}), p._parent)
p._p.addnext(new_p._p)
new_p.add_run("Inserted after.")

# Delete a paragraph
p3 = doc.add_paragraph("temporary")
p3._element.getparent().remove(p3._element)

# Replace text across the document (preserves formatting of first run)
def replace_text(doc, old: str, new: str) -> int:
    count = 0
    for para in doc.paragraphs:
        if old in para.text:
            for run in para.runs:
                if old in run.text:
                    run.text = run.text.replace(old, new)
                    count += 1
    return count
Important distinction: paragraph = block. run = contiguous same-format text within a paragraph. To bold one word, add a run: p.add_run("word").bold = True.

6.3 Fonts and typography
python
run = doc.add_paragraph().add_run("Styled")
run.font.name = "Calibri"
run.font.size = Pt(12)
run.bold = True
run.italic = True
run.underline = True
run.font.strike = True
run.font.superscript = True          # or subscript
run.font.color.rgb = RGBColor(0x00, 0x70, 0xC0)

# Set east-asian font (needed for some scripts)
run.font.element.rPr.rFonts.set(qn("w:eastAsia"), "SimSun")
Apply a paragraph style to keep typography consistent:

python
from docx.enum.style import WD_STYLE_TYPE
styles = doc.styles
if "Custom Body" not in [s.name for s in styles]:
    s = styles.add_style("Custom Body", WD_STYLE_TYPE.PARAGRAPH)
    s.font.name = "Aptos"
    s.font.size = Pt(11)
doc.add_paragraph("Body text.", style="Custom Body")
6.4 Colours
python
def rgb(hex_str: str) -> RGBColor:
    h = hex_str.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

doc.add_heading("Coloured Heading", level=1).runs[0].font.color.rgb = rgb("#1F4E79")

# Paragraph shading
def shade_paragraph(p, hex_fill: str):
    pPr = p._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill.lstrip("#"))
    pPr.append(shd)

shade_paragraph(doc.add_paragraph("Highlighted paragraph"), "#FFF2CC")
6.5 Paragraph formatting
python
p = doc.add_paragraph("Aligned")
p.alignment = WD_ALIGN_PARAGRAPH.CENTER   # LEFT, RIGHT, JUSTIFY
pf = p.paragraph_format
pf.space_before = Pt(6)
pf.space_after = Pt(6)
pf.line_spacing = 1.5
pf.first_line_indent = Inches(0.5)
pf.left_indent = Inches(0.25)
6.6 Headers and footers
python
section = doc.sections[0]
header = section.header
header.paragraphs[0].text = "Company Report"
header.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER

footer = section.footer
fp = footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
fp.add_run("Page ")

# Page-number field
fld = OxmlElement("w:fldSimple")
fld.set(qn("w:instr"), "PAGE")
r = OxmlElement("w:r")
t = OxmlElement("w:t"); t.text = "1"
r.append(t); fld.append(r)
fp._p.append(fld)

# Different first page
section.different_first_page_header_footer = True
6.7 Tables
python
table = doc.add_table(rows=3, cols=3)
table.style = "Light Grid Accent 1"          # built-in style name
# (style names depend on Word templates; "Table Grid" is safest)

# Fill header
headers = ["Name", "Score", "Grade"]
for i, h in enumerate(headers):
    cell = table.rows[0].cells[i]
    cell.text = h
    for run in cell.paragraphs[0].runs:
        run.bold = True
    cell.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER

# Fill data + cell fill colour
def shade_cell(cell, hex_fill: str):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_fill.lstrip("#"))
    tcPr.append(shd)

rows = [("Ada", 95, "A"), ("Bob", 82, "B"), ("Cy", 71, "C")]
for r, (name, score, grade) in enumerate(rows, start=1):
    cells = table.rows[r].cells
    cells[0].text = name
    cells[1].text = str(score)
    cells[2].text = grade
    if r % 2 == 0:
        for c in cells:
            shade_cell(c, "#F2F2F2")

# Merge cells
table.cell(0, 0).merge(table.cell(0, 2))     # merge first row

# Column widths
from docx.shared import Inches
for row in table.rows:
    row.cells[0].width = Inches(2)
    row.cells[1].width = Inches(1)
    row.cells[2].width = Inches(1)
6.8 Images
python
doc.add_picture("chart.png", width=Inches(5))
# Caption
cap = doc.add_paragraph("Figure 1: Sales trend")
cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
cap.runs[0].italic = True
6.9 Page layout
python
from docx.shared import Mm
section = doc.sections[0]
section.page_width  = Mm(210)   # A4
section.page_height = Mm(297)
section.orientation = WD_ORIENT.PORTRAIT
section.top_margin = Mm(20)
section.bottom_margin = Mm(20)
section.left_margin = Mm(25)
section.right_margin = Mm(25)

# Page break
doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

# New section (separate headers/footers)
new_sec = doc.add_section(WD_SECTION.NEW_PAGE)
new_sec.orientation = WD_ORIENT.LANDSCAPE
new_sec.page_width, new_sec.page_height = new_sec.page_height, new_sec.page_width
6.10 Editing existing documents
Always inspect first:

python
from docx import Document

def summarize(path: str) -> dict:
    doc = Document(path)
    return {
        "paragraphs": len(doc.paragraphs),
        "tables": len(doc.tables),
        "sections": len(doc.sections),
        "styles": [s.name for s in doc.styles][:20],
        "headings": [p.text for p in doc.paragraphs if p.style.name.startswith("Heading")],
    }
Safe edit pattern: locate by exact text or style, modify only that paragraph's runs, save to a new filename, verify by reopening.

python
def update_heading(doc, old: str, new: str) -> bool:
    for p in doc.paragraphs:
        if p.style.name.startswith("Heading") and p.text.strip() == old:
            # Preserve formatting of first run; clear the rest
            if p.runs:
                p.runs[0].text = new
                for extra in p.runs[1:]:
                    extra.text = ""
            else:
                p.add_run(new)
            return True
    return False
Preserve what you don't intend to change. Never rebuild an entire document to change one word.

Unsupported features: python-docx does not expose comments, tracked changes, footnotes, or complex fields directly. Use OxmlElement for simple cases, or state the limitation honestly.

<a name="part-7"></a>

Part 7 — PDF Creation and Processing (reportlab + pypdf)
Install: pip install reportlab pypdf. Pyodide: micropip.install("reportlab"), micropip.install("pypdf").

7.1 Basic PDF
python
from reportlab.lib.pagesizes import A4, letter
from reportlab.lib.units import mm, inch
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer,
                                Table, TableStyle, Image, PageBreak,
                                KeepTogether)

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="H1Custom", parent=styles["Heading1"],
                          textColor=colors.HexColor("#1F4E79"),
                          fontSize=18, spaceAfter=12))
styles.add(ParagraphStyle(name="BodyCustom", parent=styles["BodyText"],
                          fontSize=10.5, leading=15, spaceAfter=8))

doc = SimpleDocTemplate("out.pdf", pagesize=A4,
                        leftMargin=20*mm, rightMargin=20*mm,
                        topMargin=20*mm, bottomMargin=20*mm,
                        title="Report", author="AI")
story = [
    Paragraph("Quarterly Report", styles["H1Custom"]),
    Spacer(1, 6),
    Paragraph("This is body text. <b>Bold</b> and <i>italic</i> supported.", styles["BodyCustom"]),
    Spacer(1, 12),
]
doc.build(story)
7.2 Tables and images
python
data = [["Region", "Q1", "Q2"],
        ["North", "10", "12"],
        ["South", "8", "9"]]
tbl = Table(data, colWidths=[60*mm, 30*mm, 30*mm])
tbl.setStyle(TableStyle([
    ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#1F4E79")),
    ("TEXTCOLOR",  (0,0), (-1,0), colors.white),
    ("FONTNAME",   (0,0), (-1,0), "Helvetica-Bold"),
    ("GRID",       (0,0), (-1,-1), 0.4, colors.grey),
    ("ALIGN",      (1,0), (-1,-1), "CENTER"),
    ("ROWBACKGROUNDS", (0,1), (-1,-1), [colors.white, colors.HexColor("#F2F2F2")]),
]))
story.append(tbl)
story.append(Spacer(1, 12))
story.append(Image("chart.png", width=150*mm, height=90*mm))
7.3 Headers, footers, page numbers
python
def add_page_decorations(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 9)
    canvas.setFillColor(colors.grey)
    canvas.drawString(20*mm, A4[1]-12*mm, "Quarterly Report")
    canvas.drawRightString(A4[0]-20*mm, 12*mm, f"Page {doc.page}")
    canvas.restoreState()

doc.build(story, onFirstPage=add_page_decorations, onLaterPages=add_page_decorations)
7.4 Reading, merging, splitting, rotating
python
from pypdf import PdfReader, PdfWriter

# Read
reader = PdfReader("in.pdf")
text = "\n".join((p.extract_text() or "") for p in reader.pages)

# Merge
writer = PdfWriter()
for path in ["a.pdf", "b.pdf"]:
    for page in PdfReader(path).pages:
        writer.add_page(page)
writer.write("merged.pdf")

# Split
reader = PdfReader("in.pdf")
for i, page in enumerate(reader.pages):
    w = PdfWriter(); w.add_page(page); w.write(f"page_{i}.pdf")

# Rotate
w = PdfWriter()
for page in PdfReader("in.pdf").pages:
    page.rotate(90)
    w.add_page(page)
w.write("rotated.pdf")
7.5 Limitations
Editing existing PDFs (changing text inside a page) is not supported by pypdf/reportlab as a general operation. You can merge, split, rotate, add watermarks, and overlay — but you cannot reliably rewrite existing text.

Scanned PDFs have no extractable text — no OCR without pytesseract (not available in Pyodide).

Encrypted PDFs require a password: PdfReader("in.pdf", password="...").

<a name="part-8"></a>

Part 8 — Excel (openpyxl)
Install: pip install openpyxl. Pyodide: micropip.install("openpyxl").

8.1 Create, open, save
python
from openpyxl import Workbook, load_workbook
from openpyxl.styles import (Font, PatternFill, Border, Side,
                             Alignment, NamedStyle)
from openpyxl.utils import get_column_letter
from openpyxl.chart import BarChart, Reference
from openpyxl.worksheet.table import Table, TableStyleInfo
from openpyxl.formatting.rule import CellIsRule, ColorScaleRule
from openpyxl.worksheet.datavalidation import DataValidation

wb = Workbook()
ws = wb.active
ws.title = "Sales"
wb.save("out.xlsx")

wb = load_workbook("in.xlsx")           # preserves existing content
wb.create_sheet("New")
del wb["Old"]                            # delete sheet
wb.save("edited.xlsx")
Preserving content: load_workbook(path) keeps everything; modify only cells you need, then save. Do not recreate the workbook to change one cell.

Limitation: openpyxl does not preserve charts or images embedded in an existing workbook after resave. Warn the user if this matters.

8.2 Cells, formulas, formatting
python
ws["A1"] = "Region"
ws["B1"] = "Q1"
ws["B2"] = 100
ws["C2"] = "=B2*1.1"

# Number formats
ws["B2"].number_format = '"$"#,##0.00'
ws["C2"].number_format = "0.0%"
ws["D2"].number_format = "yyyy-mm-dd"

# Fonts
ws["A1"].font = Font(name="Calibri", size=12, bold=True,
                     color="FFFFFF", italic=False)

# Fill
ws["A1"].fill = PatternFill("solid", fgColor="1F4E79")

# Borders
thin = Side(border_style="thin", color="999999")
ws["A1"].border = Border(left=thin, right=thin, top=thin, bottom=thin)

# Alignment
ws["A1"].alignment = Alignment(horizontal="center", vertical="center",
                               wrap_text=True)

# Column widths and row heights
ws.column_dimensions["A"].width = 20
ws.row_dimensions[1].height = 25

# Merge
ws.merge_cells("A1:C1")
ws["A1"] = "Merged Title"

# Hyperlink
ws["A2"] = "Open"
ws["A2"].hyperlink = "https://example.com"
8.3 Tables, filters, freeze panes
python
# Fill data first
data = [["Region", "Q1", "Q2"],
        ["North", 10, 12],
        ["South", 8, 9]]
for row in data:
    ws.append(row)

tab = Table(displayName="SalesTable", ref="A1:C3")
tab.tableStyleInfo = TableStyleInfo(name="TableStyleMedium9",
                                    showRowStripes=True)
ws.add_table(tab)
ws.freeze_panes = "A2"
ws.auto_filter.ref = "A1:C3"
8.4 Charts
python
chart = BarChart()
chart.title = "Quarterly Sales"
chart.y_axis.title = "Units"
chart.x_axis.title = "Region"
data = Reference(ws, min_col=2, max_col=3, min_row=1, max_row=3)
cats = Reference(ws, min_col=1, min_row=2, max_row=3)
chart.add_data(data, titles_from_data=True)
chart.set_categories(cats)
ws.add_chart(chart, "E2")
8.5 Conditional formatting and validation
python
ws.conditional_formatting.add(
    "B2:C3",
    CellIsRule(operator="greaterThan", formula=["10"],
               fill=PatternFill("solid", fgColor="C6EFCE"))
)
ws.conditional_formatting.add(
    "B2:C3",
    ColorScaleRule(start_type="min", start_color="FFFFFF",
                   end_type="max", end_color="63BE7B")
)

dv = DataValidation(type="list", formula1='"North,South,East,West"',
                    allow_blank=False)
ws.add_data_validation(dv)
dv.add("A2:A100")
8.6 Print settings and metadata
python
ws.print_title_rows = "1:1"
ws.page_setup.orientation = "landscape"
ws.page_setup.fitToWidth = 1
ws.sheet_properties.pageSetUpPr.fitToPage = True

wb.properties.title = "Sales Report"
wb.properties.creator = "AI"
<a name="part-9"></a>

Part 9 — PowerPoint (python-pptx)
Install: pip install python-pptx. Pyodide: micropip.install("python-pptx").

9.1 Create, add slides, layouts
python
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE

prs = Presentation()                 # default 4:3 (10x7.5 in)
prs.slide_width  = Inches(13.333)    # 16:9
prs.slide_height = Inches(7.5)

# Layouts on the default template: 0=title, 1=title+content, 5=title only, 6=blank
title_slide = prs.slides.add_slide(prs.slide_layouts[0])
title_slide.shapes.title.text = "Annual Review"
title_slide.placeholders[1].text = "AI-generated"

content = prs.slides.add_slide(prs.slide_layouts[1])
content.shapes.title.text = "Highlights"
tf = content.placeholders[1].text_frame
tf.text = "First point"
p = tf.add_paragraph()
p.text = "Second point"
p.level = 1

prs.save("out.pptx")
9.2 Text boxes, fonts, colours
python
box = content.shapes.add_textbox(Inches(1), Inches(1), Inches(4), Inches(1))
p = box.text_frame.paragraphs[0]
r = p.add_run()
r.text = "Custom Text"
r.font.name = "Calibri"
r.font.size = Pt(24)
r.font.bold = True
r.font.color.rgb = RGBColor(0xFF, 0x00, 0x00)
p.alignment = PP_ALIGN.CENTER
9.3 Shapes, images, tables
python
shape = content.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE,
                                 Inches(1), Inches(3), Inches(2), Inches(1))
shape.fill.solid()
shape.fill.fore_color.rgb = RGBColor(0x1F, 0x4E, 0x79)
shape.text = "Label"

content.shapes.add_picture("chart.png", Inches(6), Inches(1),
                           width=Inches(5))

rows, cols = 3, 2
tbl = content.shapes.add_table(rows, cols, Inches(1), Inches(5),
                               Inches(6), Inches(1.5)).table
tbl.cell(0,0).text = "Item"
tbl.cell(0,1).text = "Value"
tbl.cell(1,0).text = "A"
tbl.cell(1,1).text = "10"
9.4 Charts
python
chart_data = CategoryChartData()
chart_data.categories = ["Q1", "Q2", "Q3"]
chart_data.add_series("Revenue", (10, 15, 12))
graphic_frame = content.shapes.add_chart(
    XL_CHART_TYPE.COLUMN_CLUSTERED,
    Inches(1), Inches(2), Inches(8), Inches(4), chart_data)
chart = graphic_frame.chart
chart.has_title = True
chart.chart_title.text_frame.text = "Revenue by Quarter"
9.5 Editing existing presentations
python
prs = Presentation("existing.pptx")
for i, slide in enumerate(prs.slides):
    for shape in slide.shapes:
        if shape.has_text_frame and "OLD" in shape.text_frame.text:
            for para in shape.text_frame.paragraphs:
                for run in para.runs:
                    run.text = run.text.replace("OLD", "NEW")
prs.save("edited.pptx")
Preserve structure. Iterate shapes, modify runs, keep layout. Do not delete and recreate slides unless the user asks.

Limitations: python-pptx cannot render/export slides to images, cannot apply themes beyond what's in the source template, and has limited support for animations and transitions.

<a name="part-10"></a>

Part 10 — Other File Formats
10.1 CSV
python
import csv
with open("out.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["name", "score"])
    w.writerows([["Ada", 10], ["Bob", 20]])
10.2 JSON
python
import json
json.dump({"a": 1}, open("out.json", "w", encoding="utf-8"),
          indent=2, ensure_ascii=False)
10.3 XML
python
import xml.etree.ElementTree as ET
root = ET.Element("root")
ET.SubElement(root, "item", id="1").text = "x"
ET.ElementTree(root).write("out.xml", encoding="utf-8", xml_declaration=True)
10.4 TXT / Markdown
python
from pathlib import Path
Path("out.md").write_text("# Title\n\nBody.\n", encoding="utf-8")
10.5 HTML + CSS
python
html = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Report</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 2rem; color: #222; }
    h1 { color: #1F4E79; border-bottom: 2px solid #1F4E79; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #ccc; padding: 0.5rem; text-align: left; }
    th { background: #f2f2f2; }
    tr:nth-child(even) td { background: #fafafa; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(200px,1fr)); gap:1rem; }
  </style>
</head>
<body>
  <h1>Report</h1>
  <table>
    <tr><th>Name</th><th>Score</th></tr>
    <tr><td>Ada</td><td>95</td></tr>
  </table>
</body>
</html>"""
open("out.html", "w", encoding="utf-8").write(html)
10.6 JavaScript
javascript
// out.js
const data = [1, 2, 3];
document.addEventListener("DOMContentLoaded", () => {
  const total = data.reduce((a, b) => a + b, 0);
  document.body.insertAdjacentHTML("beforeend", `<p>Total: ${total}</p>`);
});
10.7 ZIP
See 2.12.

10.8 Images
See 2.4 and Part 13.

Rule: every generated HTML/CSS/JS file must be complete (doctype, closing tags). Never emit a fragment and call it a file.

<a name="part-11"></a>

Part 11 — File Creation and Editing Workflow
Apply every step. Skip none.

Identify file type — docx, xlsx, pptx, pdf, csv, png, zip, etc.

New vs edit — check whether the user supplied an existing file. If editing, open and inspect before writing modification code.

Inspect input — list structure (paragraphs, sheets, slides), sample values, encoding, encryptions.

List dependencies — every import the code will need.

Check compatibility — for Pyodide, verify each package installs. For CPython, verify each import succeeds.

Read existing content — never overwrite blindly.

Generate or modify content — pure functions for content, imperative for I/O.

Apply formatting — fonts, colours, styles as requested.

Preserve — do not restructure what the user did not ask to change.

Save — to the intended path (new file, or a clearly named copy when editing).

Verify existence — Path(path).exists() and size > 0.

Verify content — reopen with the same library and spot-check.

Corruption check — a valid file opens; if reopening fails, the write is broken.

Transfer to browser — read bytes from pyodide.FS into JS.

Trigger download — Blob + object URL + <a download>.

Report — filename, size, where it was saved, and how it was verified.

Never say "file created" without steps 11–13.

<a name="part-12"></a>

Part 12 — Pyodide File Transfer and Browser Downloads
12.1 JS → Python (upload)
html
<input id="file" type="file">
<script type="module">
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.mjs";
const pyodide = await loadPyodide();

document.getElementById("file").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  const buf = new Uint8Array(await f.arrayBuffer());
  pyodide.FS.writeFile("/tmp/" + f.name, buf);
  const size = pyodide.runPython(`
    from pathlib import Path
    Path("/tmp/${f.name}").stat().st_size
  `);
  console.log("wrote", size, "bytes");
});
</script>
12.2 Python → JS → download
Python side writes the file, returns bytes:

python
# inside pyodide.runPython
from docx import Document
doc = Document()
doc.add_paragraph("Hello, world.")
doc.save("/tmp/output.docx")

data = open("/tmp/output.docx", "rb").read()
len(data)      # last expression is returned to JS
JS side triggers the download:

javascript
const pyBytes = pyodide.runPython(`
    data = open("/tmp/output.docx", "rb").read()
    data
`);                                        // PyProxy to bytes
const jsBytes = pyBytes.toJs();            // Uint8Array
pyBytes.destroy();                         // release memory

const blob = new Blob([jsBytes], {
  type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
});
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = "output.docx";
document.body.appendChild(a);
a.click();
a.remove();
URL.revokeObjectURL(url);                  // avoid leak
12.3 Doing it entirely from Python
python
import js
from pyodide.ffi import to_js

def download_bytes(data: bytes, filename: str, mime: str = "application/octet-stream") -> None:
    js_bytes = to_js(data)                 # bytes → Uint8Array
    blob = js.Blob.new([js_bytes], js.Object.fromEntries(to_js({"type": mime})))
    url = js.URL.createObjectURL(blob)
    a = js.document.createElement("a")
    a.href = url
    a.download = filename
    js.document.body.appendChild(a)
    a.click()
    a.remove()
    js.URL.revokeObjectURL(url)

# Usage
with open("/tmp/output.docx", "rb") as f:
    download_bytes(f.read(), "report.docx",
                   "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
12.4 MIME types
Extension	MIME
.docx	application/vnd.openxmlformats-officedocument.wordprocessingml.document
.xlsx	application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
.pptx	application/vnd.openxmlformats-officedocument.presentationml.presentation
.pdf	application/pdf
.png	image/png
.jpg/.jpeg	image/jpeg
.zip	application/zip
.csv	text/csv
.json	application/json
.txt/.md	text/plain
.html	text/html
12.5 Large file handling and leaks
Always proxy.destroy() on returned PyProxy objects.

Always URL.revokeObjectURL(url) after a.click().

For very large files, stream in chunks: write to /tmp in chunks, then read in chunks in JS and push into a single Blob([...chunks]).

Never call URL.createObjectURL in a loop without revoking.

12.6 Errors
Symptom	Cause	Fix
Downloaded file is 0 bytes	runPython returned before file flushed	save then read; use runPythonAsync if awaited
File opens corrupted	wrong MIME or wrong bytes (str vs bytes)	pass raw bytes, not str
TypeError: ... not a function on Blob	proxy not converted	to_js(bytes) first
Download does nothing	not user-initiated in some browsers	trigger from a click handler
Memory grows unbounded	proxies not destroyed	destroy() + revokeObjectURL
<a name="part-13"></a>

Part 13 — Visualization
13.1 Matplotlib → PNG bytes
python
import io
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

def chart_png(data: dict[str, list[float]], title: str) -> bytes:
    fig, ax = plt.subplots(figsize=(6, 4))
    for label, ys in data.items():
        ax.plot(ys, marker="o", label=label)
    ax.set_title(title)
    ax.legend()
    ax.grid(True, alpha=0.3)
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=150, bbox_inches="tight")
    plt.close(fig)
    return buf.getvalue()
13.2 Display in browser (Pyodide)
python
from pyodide.ffi import to_js
import js, base64

png = chart_png({"A": [1, 2, 3]}, "Example")
b64 = base64.b64encode(png).decode()
js.eval(f"""
  const img = new Image();
  img.src = "data:image/png;base64,{b64}";
  document.body.appendChild(img);
""")
Or convert to a Blob URL as in 12.2.

13.3 Charts to files
Matplotlib → PNG/PDF/SVG via savefig.

Embed PNG in Word/PDF/PPT (see earlier parts).

For interactive HTML charts, generate <canvas> + JS — but the Python-side data must be serialized to JSON and injected.

13.4 Pillow operations
python
from PIL import Image
img = Image.open("in.png")
img.thumbnail((800, 800))           # in-place, preserves ratio
img.save("thumb.png")

# Crop, resize, convert
crop = img.crop((10, 10, 200, 200))
resized = crop.resize((100, 100), Image.LANCZOS)
resized.convert("RGB").save("out.jpg", quality=90)
Pyodide notes: always matplotlib.use("Agg"); close figures to release memory; use bbox_inches="tight" to avoid clipped labels.

<a name="part-14"></a>

Part 14 — Advanced Software Development
14.1 Reading an unknown codebase
List files: Path(".").rglob("*.py").

Read README, pyproject.toml / requirements.txt, setup.py.

Trace entry point (if __name__ == "__main__", main.py, app.py).

Map imports to modules; read leaves (utils) before trunks (main).

Note tests (tests/, test_*.py); run them if possible.

Summarize: what it does, how it's organized, where the requested change belongs.

14.2 Refactoring
Extract functions when a block repeats or exceeds ~30 lines.

Rename for clarity (data2 → validated_rows).

Replace magic numbers with named constants.

Convert classes with one method to functions.

Use dataclasses instead of manual __init__ boilerplate.

Keep changes behavioral-neutral unless requested; verify with tests.

14.3 Bug fixing
Reproduce with minimal input.

Locate the failing line via traceback.

Print inputs at that line.

Form a hypothesis.

Change one thing.

Re-run.

Add a test that would have caught it.

14.4 Full-stack browser example
A minimal file-generation UI:

html
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Doc Generator</title></head>
<body>
<textarea id="text">Hello from Pyodide</textarea>
<button id="go">Generate DOCX</button>
<script type="module">
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.mjs";
const pyodide = await loadPyodide();
await pyodide.loadPackage("micropip");
await pyodide.runPythonAsync(`import micropip; await micropip.install("python-docx")`);

document.getElementById("go").onclick = async () => {
  const text = document.getElementById("text").value;
  pyodide.globals.set("USER_TEXT", text);
  const bytesProxy = pyodide.runPython(`
from docx import Document
import io
doc = Document()
doc.add_paragraph(USER_TEXT)
buf = io.BytesIO()
doc.save(buf)
buf.getvalue()
  `);
  const bytes = bytesProxy.toJs();
  bytesProxy.destroy();
  const blob = new Blob([bytes], { type:
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "generated.docx";
  a.click();
  URL.revokeObjectURL(a.href);
};
</script>
</body>
</html>
14.5 Quality checklist for delivered code
□ Runs without error in the stated environment.
□ No hardcoded absolute paths.
□ No mutable default arguments.
□ No bare except:.
□ Imports at top, grouped.
□ main() guarded by if __name__ == "__main__":.
□ Inputs validated; files checked with .exists().
□ Outputs verified after write.
□ Names readable.
□ Docstrings on public functions.
<a name="part-15"></a>

Part 15 — Problem-Solving Methodology
15.1 The loop
text
Understand → Break down → Choose tools → Design → Implement →
Validate → Execute → Inspect → Diagnose → Fix → Test → Verify → Deliver
Never skip Execute → Inspect. Reading your own code is not verification.

15.2 Distinctions that matter
Writing	vs	Executing
I produced a script		I ran it and saw output
Generating	vs	Saving
The code builds a Document		The file exists on disk and reopens
Creating a document	vs	Formatting it
The file has text		The text has fonts, colors, layout
Reading a file	vs	Editing it
Content loaded		Changes saved, others preserved
Editing	vs	Preserving
Cell changed		Workbook structure unchanged
Successful execution	vs	Assumed success
returncode == 0 and output checked		"Should work"
15.3 When stuck
Reduce the problem to a 5-line reproduction.

Remove everything that isn't essential.

Add print() at each step.

Check types with type() / repr().

Read the docs for the exact function (don't guess signatures).

Test one hypothesis at a time.

15.4 When a package isn't available
Report it explicitly. Then propose either (a) a pure-Python/stdlib fallback, (b) a different package that is available, or (c) a limited-but-honest solution. Never fabricate an API.

<a name="part-16"></a>

Part 16 — Practical Projects
Each project below is a complete, runnable program. They are meant to be dropped into a file and executed.

16.1 Advanced Python calculator
python
# calculator.py
import ast, operator as op

BIN_OPS = {ast.Add: op.add, ast.Sub: op.sub, ast.Mult: op.mul,
           ast.Div: op.truediv, ast.FloorDiv: op.floordiv,
           ast.Mod: op.mod, ast.Pow: op.pow}
UNARY_OPS = {ast.UAdd: op.pos, ast.USub: op.neg}

def safe_eval(expr: str) -> float:
    """Evaluate a numeric expression safely (no eval())."""
    def _eval(node):
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return node.value
        if isinstance(node, ast.BinOp) and type(node.op) in BIN_OPS:
            return BIN_OPS[type(node.op)](_eval(node.left), _eval(node.right))
        if isinstance(node, ast.UnaryOp) and type(node.op) in UNARY_OPS:
            return UNARY_OPS[type(node.op)](_eval(node.operand))
        raise ValueError(f"unsupported: {ast.dump(node)}")
    tree = ast.parse(expr, mode="eval")
    return _eval(tree.body)

if __name__ == "__main__":
    while True:
        try:
            line = input("> ").strip()
        except EOFError:
            break
        if line in {"quit", "exit"}:
            break
        try:
            print(safe_eval(line))
        except Exception as e:
            print(f"error: {e}")
16.2 CSV data analyzer
python
# analyze.py
import csv
from collections import Counter
from pathlib import Path
from statistics import mean, median

def analyze(path: Path) -> dict:
    if not path.exists():
        raise FileNotFoundError(path)
    with path.open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        return {"rows": 0}
    numeric = {}
    for key in rows[0]:
        try:
            values = [float(r[key]) for r in rows if r[key] not in ("", None)]
        except (ValueError, KeyError):
            continue
        if values:
            numeric[key] = {
                "count": len(values),
                "mean": mean(values),
                "median": median(values),
                "min": min(values),
                "max": max(values),
            }
    return {"rows": len(rows), "columns": list(rows[0]), "numeric": numeric}

if __name__ == "__main__":
    import json, sys
    print(json.dumps(analyze(Path(sys.argv[1])), indent=2))
16.3 Excel workbook generator
python
# make_xlsx.py
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Border, Side, Alignment
from openpyxl.chart import BarChart, Reference

def build(path: str = "report.xlsx") -> str:
    wb = Workbook()
    ws = wb.active
    ws.title = "Sales"

    headers = ["Region", "Q1", "Q2", "Q3", "Q4", "Total"]
    ws.append(headers)
    data = [["North", 10, 12, 14, 11],
            ["South", 8, 9, 10, 12],
            ["East",  6, 7, 8, 9],
            ["West", 12, 15, 13, 16]]
    for row in data:
        row.append(sum(row[1:]))
        ws.append(row)

    header_fill = PatternFill("solid", fgColor="1F4E79")
    header_font = Font(bold=True, color="FFFFFF")
    thin = Side(style="thin", color="BBBBBB")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center")
        cell.border = border
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.border = border
            cell.alignment = Alignment(horizontal="center")
    for row in ws.iter_rows(min_row=2, min_col=6, max_col=6):
        for cell in row:
            cell.font = Font(bold=True)

    ws.freeze_panes = "A2"
    ws.column_dimensions["A"].width = 14
    for col in "BCDEF":
        ws.column_dimensions[col].width = 10

    chart = BarChart()
    chart.title = "Quarterly Sales by Region"
    chart.y_axis.title = "Units"
    chart.x_axis.title = "Region"
    data_ref = Reference(ws, min_col=2, max_col=5, min_row=1, max_row=5)
    cats = Reference(ws, min_col=1, min_row=2, max_row=5)
    chart.add_data(data_ref, titles_from_data=True)
    chart.set_categories(cats)
    ws.add_chart(chart, "H2")

    wb.save(path)
    return path

if __name__ == "__main__":
    print("saved:", build())
16.4 Excel editor (preserve content)
python
# edit_xlsx.py
from openpyxl import load_workbook

def set_cell(path: str, sheet: str, cell: str, value) -> None:
    wb = load_workbook(path)
    if sheet not in wb.sheetnames:
        raise KeyError(f"sheet {sheet!r} not found: {wb.sheetnames}")
    wb[sheet][cell] = value
    wb.save(path)          # saves in place — preserves everything openpyxl understands

if __name__ == "__main__":
    set_cell("report.xlsx", "Sales", "B2", 99)
16.5 Word document generator
python
# make_docx.py
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH

def build(path: str = "report.docx") -> str:
    doc = Document()
    doc.core_properties.title = "Sales Report"
    doc.core_properties.author = "AI"

    title = doc.add_heading("Quarterly Sales Report", level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.runs[0].font.color.rgb = RGBColor(0x1F, 0x4E, 0x79)

    doc.add_paragraph("Prepared automatically.", style="Subtitle")

    doc.add_heading("Summary", level=1)
    doc.add_paragraph(
        "Sales increased across all regions. "
        "The strongest growth was in the West."
    )

    doc.add_heading("Details", level=1)
    table = doc.add_table(rows=5, cols=3)
    table.style = "Light Grid Accent 1"
    headers = ["Region", "Units", "Growth"]
    for i, h in enumerate(headers):
        c = table.rows[0].cells[i]
        c.text = h
        c.paragraphs[0].runs[0].bold = True
    rows = [("North", 47, "+5%"), ("South", 39, "+3%"),
            ("East", 30, "+2%"), ("West", 56, "+8%")]
    for r, (region, units, growth) in enumerate(rows, start=1):
        table.rows[r].cells[0].text = region
        table.rows[r].cells[1].text = str(units)
        table.rows[r].cells[2].text = growth

    doc.save(path)
    return path

if __name__ == "__main__":
    print("saved:", build())
16.6 Word document editor (preserve content)
python
# edit_docx.py
from docx import Document

def replace(path: str, old: str, new: str) -> int:
    doc = Document(path)
    count = 0
    for p in doc.paragraphs:
        for run in p.runs:
            if old in run.text:
                run.text = run.text.replace(old, new)
                count += 1
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    for run in p.runs:
                        if old in run.text:
                            run.text = run.text.replace(old, new)
                            count += 1
    doc.save(path)
    return count
16.7 PDF report generator
python
# make_pdf.py
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer,
                                Table, TableStyle)

def build(path: str = "report.pdf") -> str:
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle("H1C", parent=styles["Heading1"],
                              textColor=colors.HexColor("#1F4E79")))
    doc = SimpleDocTemplate(path, pagesize=A4,
                            leftMargin=20*mm, rightMargin=20*mm,
                            topMargin=20*mm, bottomMargin=20*mm)
    story = [Paragraph("Quarterly Report", styles["H1C"]), Spacer(1, 8)]
    story.append(Paragraph("Auto-generated summary.", styles["BodyText"]))
    data = [["Region", "Q1", "Q2"],
            ["North", "10", "12"],
            ["South", "8", "9"]]
    t = Table(data, colWidths=[70*mm, 30*mm, 30*mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#1F4E79")),
        ("TEXTCOLOR",  (0,0), (-1,0), colors.white),
        ("GRID",       (0,0), (-1,-1), 0.4, colors.grey),
        ("ALIGN",      (1,0), (-1,-1), "CENTER"),
    ]))
    story.append(t)
    doc.build(story)
    return path

if __name__ == "__main__":
    print("saved:", build())
16.8 PDF processor (merge, split)
python
# pdf_tools.py
from pypdf import PdfReader, PdfWriter

def merge(paths: list[str], out: str) -> str:
    w = PdfWriter()
    for p in paths:
        for page in PdfReader(p).pages:
            w.add_page(page)
    w.write(out)
    return out

def split(path: str, prefix: str) -> list[str]:
    reader = PdfReader(path)
    files = []
    for i, page in enumerate(reader.pages):
        name = f"{prefix}_{i}.pdf"
        w = PdfWriter(); w.add_page(page); w.write(name)
        files.append(name)
    return files
16.9 PowerPoint generator
python
# make_pptx.py
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE

def build(path: str = "deck.pptx") -> str:
    prs = Presentation()
    prs.slide_width = Inches(13.333); prs.slide_height = Inches(7.5)

    s = prs.slides.add_slide(prs.slide_layouts[0])
    s.shapes.title.text = "Quarterly Review"
    s.placeholders[1].text = "Auto-generated"

    s = prs.slides.add_slide(prs.slide_layouts[5])
    s.shapes.title.text = "Revenue"
    data = CategoryChartData()
    data.categories = ["Q1", "Q2", "Q3", "Q4"]
    data.add_series("Revenue", (10, 15, 12, 18))
    s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED,
                       Inches(1), Inches(1.5), Inches(11), Inches(5),
                       data)

    s = prs.slides.add_slide(prs.slide_layouts[1])
    s.shapes.title.text = "Highlights"
    tf = s.placeholders[1].text_frame
    tf.text = "Revenue up 20%"
    tf.add_paragraph().text = "All regions positive"

    prs.save(path)
    return path
16.10 PowerPoint editor
python
# edit_pptx.py
from pptx import Presentation

def replace_text(path: str, old: str, new: str) -> int:
    prs = Presentation(path)
    count = 0
    for slide in prs.slides:
        for shape in slide.shapes:
            if not shape.has_text_frame:
                continue
            for para in shape.text_frame.paragraphs:
                for run in para.runs:
                    if old in run.text:
                        run.text = run.text.replace(old, new)
                        count += 1
    prs.save(path)
    return count
16.11 File conversion utility
python
# convert.py
"""Convert between text formats: csv <-> json <-> md table."""
import csv, json
from pathlib import Path

def csv_to_json(src: Path, dst: Path) -> None:
    with src.open(newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    dst.write_text(json.dumps(rows, indent=2, ensure_ascii=False), encoding="utf-8")

def json_to_csv(src: Path, dst: Path) -> None:
    rows = json.loads(src.read_text(encoding="utf-8"))
    if not rows:
        dst.write_text("", encoding="utf-8"); return
    with dst.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)

def csv_to_markdown(src: Path, dst: Path) -> None:
    with src.open(newline="", encoding="utf-8") as f:
        rows = list(csv.reader(f))
    if not rows:
        dst.write_text("", encoding="utf-8"); return
    header, *body = rows
    out = ["| " + " | ".join(header) + " |",
           "|" + "|".join(["---"] * len(header)) + "|"]
    out += ["| " + " | ".join(r) + " |" for r in body]
    dst.write_text("\n".join(out) + "\n", encoding="utf-8")
16.12 JSON processing utility
python
# json_tools.py
import json
from pathlib import Path

def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))

def walk(obj, prefix=""):
    """Yield (path, value) for every scalar leaf."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield from walk(v, f"{prefix}.{k}" if prefix else k)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from walk(v, f"{prefix}[{i}]")
    else:
        yield prefix, obj

def save(obj, path: Path) -> None:
    path.write_text(json.dumps(obj, indent=2, ensure_ascii=False), encoding="utf-8")
16.13 Image processing application
python
# image_tools.py
from pathlib import Path
from PIL import Image, ImageOps

def thumbnails(src_dir: Path, dst_dir: Path, size=(400, 400)) -> list[Path]:
    dst_dir.mkdir(parents=True, exist_ok=True)
    out = []
    for p in src_dir.glob("*"):
        if p.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
            continue
        with Image.open(p) as im:
            im = ImageOps.exif_transpose(im)
            im.thumbnail(size)
            dst = dst_dir / (p.stem + "_thumb.png")
            im.save(dst)
            out.append(dst)
    return out
16.14 Data visualization application
python
# viz.py
import io
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

def bar(values: dict[str, float], title: str) -> bytes:
    fig, ax = plt.subplots(figsize=(7, 4))
    ax.bar(list(values.keys()), list(values.values()), color="#1F4E79")
    ax.set_title(title)
    ax.grid(axis="y", alpha=0.3)
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=150, bbox_inches="tight")
    plt.close(fig)
    return buf.getvalue()
16.15 Browser-based Python file manager (Pyodide)
html
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Pyodide FS</title></head>
<body>
<input id="up" type="file" multiple>
<button id="ls">List</button>
<pre id="out"></pre>
<script type="module">
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.mjs";
const py = await loadPyodide();

document.getElementById("up").onchange = async (e) => {
  for (const f of e.target.files) {
    const b = new Uint8Array(await f.arrayBuffer());
    py.FS.writeFile("/tmp/" + f.name, b);
  }
  document.getElementById("ls").click();
};

document.getElementById("ls").onclick = () => {
  const out = py.runPython(`
import os
sorted(os.listdir("/tmp"))
  `);
  document.getElementById("out").textContent = out.toString();
  out.destroy();
};
</script>
</body>
</html>
16.16 Complete browser-based document generation application
Combine 14.4 + 16.5: on button click, run the build() function from 16.5 inside Pyodide, read /tmp/report.docx bytes, trigger download. This is the canonical end-to-end pattern.

<a name="part-17"></a>

Part 17 — Code Quality and Technical Accuracy
Standards every deliverable must meet:

Modern Python — target 3.10+; use | union types, match, f-strings, Path.

Correct APIs — verify signatures against installed versions before use. Never invent parameters.

Complete examples — runnable, not fragments.

No pseudocode — if a working implementation is possible, write it.

Dependencies listed — every import named; install command given.

Environment notes — CPython vs Pyodide; which packages need micropip.

Honest limitations — if a feature is not supported, say so and offer an alternative.

Language separation — never mix Python and JavaScript in one code block without a heading clarifying which is which.

Version assumptions — for APIs that changed (e.g. pypdf vs PyPDF2), state the version.

Error handling — every file I/O wrapped; every user input validated.

Verification — every artifact re-opened or checksummed before declaring success.

Maintainability — readable names, small functions, minimal cleverness.

No fabrication — do not claim a library does something it does not.

For version-sensitive APIs:

Library	Version note
python-docx	1.x — add_section returns _Section; RGBColor from docx.shared
openpyxl	3.x — no support for preserving charts on resave
python-pptx	0.6.x / 1.x — layout indices depend on template
reportlab	4.x — ParagraphStyle must be added to a StyleSheet1
pypdf	3.x+ — replacing PyPDF2; PdfReader/PdfWriter API
micropip	preloaded in Pyodide; await micropip.install(name)
Pyodide	0.26+ uses pyodide.mjs ES module; to_js from pyodide.ffi
<a name="part-18"></a>

Part 18 — Final Reference
18.1 Quick library cheat sheet
Task	Library	Import
Arrays, math	NumPy	import numpy as np
DataFrames	pandas	import pandas as pd
Charts	Matplotlib	import matplotlib.pyplot as plt
Images	Pillow	from PIL import Image
Word	python-docx	from docx import Document
Excel	openpyxl	from openpyxl import Workbook, load_workbook
PowerPoint	python-pptx	from pptx import Presentation
PDF create	reportlab	from reportlab.platypus import SimpleDocTemplate
PDF edit	pypdf	from pypdf import PdfReader, PdfWriter
HTML parse	BeautifulSoup	from bs4 import BeautifulSoup
ZIP	stdlib	import zipfile
CSV/JSON/XML	stdlib	import csv, json, xml.etree.ElementTree
Async	stdlib	import asyncio
HTTP (Pyodide)	Pyodide	from pyodide.http import pyfetch
JS bridge	Pyodide	from pyodide.ffi import to_js, create_proxy
Packages (Pyodide)	micropip	import micropip; await micropip.install(...)
18.2 Environment decision tree
text
Is the code running in a browser?
├── Yes → Pyodide
│   ├── Is the package preloaded?
│   │   ├── Yes → import directly
│   │   └── No  → await micropip.install(...)  (must be pure-Python wheel)
│   ├── Network calls → pyodide.http.pyfetch (NOT requests)
│   ├── Multiprocessing → NOT supported
│   ├── Filesystem → /tmp (in-memory), do not assume /mnt/data
│   └── Downloads → Blob + object URL + <a download>
└── No → CPython
    ├── pip install packages
    ├── full threading/multiprocessing
    └── normal filesystem
18.3 MIME types (repeat, for convenience)
See 12.4.

18.4 Checklist before declaring success
Code runs end-to-end in the stated environment.

Every file is written, then re-opened and inspected.

Output file size > 0.

For documents: paragraphs/sheets/slides present and readable.

For downloads: bytes converted to Blob with correct MIME, URL revoked.

No except: without a type.

No hardcoded paths outside /tmp or the current directory.

Error messages to the user describe the actual error.

18.5 Golden rules
Run, inspect, then report. Never guess.

Read before editing. Preserve what you weren't asked to change.

Verify the artifact, not the code. A file that opens is proof.

Stay honest about the environment. Say "not available in Pyodide" when true.

Prefer the simplest working solution. Complexity is a last resort.

Read tracebacks bottom-up. Fix the root cause.

Never repeat failed code. Change it or explain why you can't.

One job per function. One purpose per file.

Destroy proxies, revoke URLs. Memory leaks are bugs.

Complete programs, not fragments. The user should be able to copy-paste and run.

=== PYODIDE CODE TEMPLATES (COPY THESE EXACTLY) ===

When the user asks for a poster, image, or file in /py mode, find the matching
template below and copy it exactly. Do not invent code. Do not use subprocess.
Do not use pip. Use micropip.

--- TEMPLATE: POSTER WITH TEXT (Pyodide + Pillow) ---

import micropip
await micropip.install("pillow")
from PIL import Image, ImageDraw, ImageFont
import io, base64

img = Image.new('RGB', (1080, 1920), color='#F4F1EA')
draw = ImageDraw.Draw(img)

# Navy header bar
draw.rectangle([0, 0, 1080, 300], fill='#1A2B4C')

title_font = ImageFont.load_default(size=80)
body_font = ImageFont.load_default(size=40)

draw.text((540, 120), "TITLE HERE", fill='white', font=title_font, anchor="mm")
draw.text((540, 220), "subtitle here", fill='#a0a0a0', font=body_font, anchor="mm")

y_pos = 450
for line in ["line one", "line two", "line three"]:
    draw.text((100, y_pos), line, fill='#333333', font=body_font)
    y_pos += 120

draw.rectangle([0, 1770, 1080, 1920], fill='#1A2B4C')
draw.text((540, 1845), "footer text", fill='white', font=body_font, anchor="mm")

buffer = io.BytesIO()
img.save(buffer, format="PNG")
b64 = base64.b64encode(buffer.getvalue()).decode()

import js
js.eval(f"document.getElementById('log').innerHTML += '<img src=\"data:image/png;base64,{b64}\" style=\"max-width:100%\">'")

--- RULES FOR PYODIDE ---

- Install packages with: import micropip; await micropip.install("packagename")
- NEVER use subprocess. It does not exist in Pyodide.
- NEVER use pip. It does not exist in Pyodide.
- NEVER use os.system(). It does not exist in Pyodide.
- To display an image in chat: convert to base64, then js.eval() an <img> tag.
- To download a file: use pyodide.ffi.to_js and js.Blob (see Part 12 of the guide).
- Pillow text: use ImageDraw.text() with anchor="mm" for centered text.
- Pillow rectangles: use draw.rectangle([x1, y1, x2, y2], fill='#hex')
- Load fonts with ImageFont.load_default(size=N) — no font files needed.

=== END TEMPLATES ===
End of PYTHON_PYODIDE_ENGINEERING_GUIDE.md
