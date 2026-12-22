// This file holds the PIXEL PICTURE.

// Every letter is one colour. You can add your own!
const colours = {
  R: "#f0433a", // red
  Y: "#ffd23f", // yellow
  G: "#3fae5a", // green
  D: "#23804a", // dark green
  W: "#ffffff", // white
  P: "#7b4fd6", // purple
  ".": "#8fd3ff" // sky
};

// Here is the picture. Every letter is one square on the wall.
// Change some letters, save, and refresh the page.
// Keep every row the same length.
const picture = [
  "....WWW......................YYYY",
  "...WWWWW.........WWWW........YYYY",
  "..............................YYY",
  ".................................",
  "...RRR..R...R.R...R..RRR..R...R..",
  "..R...R.R...R.RR.RR.R...R.RR..R..",
  "..R...R..R.R..R.R.R.R...R.RR..R..",
  "..RRRRR...R...R.R.R.R...R.R.R.R..",
  "..R...R...R...R...R.R...R.R..RR..",
  "..R...R...R...R...R.R...R.R..RR..",
  "..R...R...R...R...R..RRR..R...R..",
  "..GGGGGGGGGGGG...................",
  "GGGGGGGGGGGGGGGGG..............GG",
  "GGGGGGGGDDDDDDDGGGGGGG.....DDDDDD",
  "GGGGDDDDDDDDDDDDDDDGGGGDDDDDDDDDD"
];

const wall = document.getElementById("wall");
const palette = document.getElementById("colours");
let brush = "Y"; // the colour you start painting with

// Draw the picture, one square at a time.
function draw() {
  wall.innerHTML = "";
  wall.style.gridTemplateColumns = `repeat(${picture[0].length}, 1fr)`;
  for (const row of picture) {
    for (const letter of row) {
      const square = document.createElement("i");
      square.style.background = colours[letter];
      wall.append(square);
    }
  }
}

// Paint the square that is under the mouse or finger.
function paint(event) {
  const square = document.elementFromPoint(event.clientX, event.clientY);
  if (square && square.parentElement === wall) {
    square.style.background = colours[brush];
  }
}
wall.addEventListener("pointerdown", paint);
wall.addEventListener("pointermove", (event) => {
  if (event.buttons) paint(event);
});

// Make one button for every colour.
const names = { R: "Red", Y: "Yellow", G: "Green", D: "Dark green", W: "White", P: "Purple", ".": "Sky blue" };
for (const letter in colours) {
  const button = document.createElement("button");
  button.type = "button";
  button.style.background = colours[letter];
  button.setAttribute("aria-label", names[letter] || letter);
  button.setAttribute("aria-pressed", letter === brush);
  button.addEventListener("click", () => {
    brush = letter;
    for (const other of palette.children) {
      other.setAttribute("aria-pressed", other === button);
    }
  });
  palette.append(button);
}

// "Mix it up" gives every square a random colour.
document.getElementById("mix").addEventListener("click", () => {
  const all = Object.values(colours);
  for (const square of wall.children) {
    square.style.background = all[Math.floor(Math.random() * all.length)];
  }
});
document.getElementById("reset").addEventListener("click", draw);

draw();
