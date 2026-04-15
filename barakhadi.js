// =====================================================
// CONFIG
// =====================================================
const svgWidth = 1200;
const svgHeight = 850;

const margin = { top: 150, right: 40, bottom: 40, left: 80 };
const transitionMs = 300;

// Barakhadi wrapping
const ROWS_PER_BLOCK = 14;
const BLOCK_GAP = 40;

// =====================================================
// SVG
// =====================================================
const svg = d3.select("#chart")
  .attr("width", svgWidth)
  .attr("height", svgHeight);

// =====================================================
// STATE
// =====================================================
let fullData = [];
let barakhadiCells = [];

let currentUser = null;
let viewMode = "single";
let selectedMilestone = 0;

let layout = {
  cellSize: 24,
  offsetX: margin.left,
  offsetY: margin.top
};

// =====================================================
// STATE → COLOR (MILESTONE AWARE)
// =====================================================
function getSingleState(d) {

  if (
    d.acquired_milestone !== null &&
    d.acquired_milestone <= selectedMilestone
  ) return "familiar";

  if (
    d.first_seen_milestone !== null &&
    d.first_seen_milestone <= selectedMilestone
  ) return "target";

  return "not_seen";
}

function singleColor(d) {
  const s = getSingleState(d);
  if (s === "familiar") return "#43A047";
  if (s === "target") return "#E53935";
  return "#E0E0E0";
}

// =====================================================
// LOAD DATA
// =====================================================
d3.csv("barakhadi_all_users.csv", d => ({
  userid: d.userid,
  character: d.character,
  row: +d.row_index,
  col: +d.col_index,
  char_type: d.char_type,

  acquired_milestone:
    d.acquired_milestone !== "" ? +d.acquired_milestone : null,

  first_seen_milestone:
    d.first_seen_milestone !== "" ? +d.first_seen_milestone : null
})).then(data => {

  // Only barakhadi grid
  fullData = data.filter(d => d.char_type === "barakhadi");

  // Unique grid definition
  barakhadiCells = Array.from(
    d3.group(fullData, d => `${d.row}-${d.col}`).values(),
    v => v[0]
  );

  // -------------------------------
  // View selector
  // -------------------------------
  d3.select("#viewMode")
    .selectAll("option")
    .data([
      { label: "Single Child", value: "single" },
      { label: "All Children", value: "all" }
    ])
    .enter()
    .append("option")
    .attr("value", d => d.value)
    .text(d => d.label);

  d3.select("#viewMode").on("change", function () {
    viewMode = this.value;
    redraw();
  });

  // -------------------------------
  // User selector
  // -------------------------------
  const users = [...new Set(fullData.map(d => d.userid))].sort();
  currentUser = users[0];

  const userSelect = d3.select("#userSelect");

  userSelect.selectAll("option")
    .data(users)
    .enter()
    .append("option")
    .attr("value", d => d)
    .text(d => d);

  userSelect.on("change", function () {
    currentUser = this.value;
    redraw();
  });

  // -------------------------------
  // Milestone slider + play button
  // -------------------------------
  const maxMilestone = d3.max(
    fullData.map(d =>
      d.acquired_milestone !== null
        ? d.acquired_milestone
        : d.first_seen_milestone
    )
  );

  const slider = document.getElementById("milestoneSlider");
  const milestoneLabel = document.getElementById("milestoneLabel");
  const playBtn = document.getElementById("playBtn");
  const ticksContainer = document.getElementById("sliderTicks");

  slider.max = maxMilestone;
  slider.value = 0;

  // Build tick labels
  for (let i = 0; i <= maxMilestone; i++) {
    const tick = document.createElement("span");
    tick.textContent = `M${i}`;
    ticksContainer.appendChild(tick);
  }

  function setMilestone(val) {
    selectedMilestone = val;
    slider.value = val;
    milestoneLabel.textContent = `M${val}`;
    redraw();
  }

  slider.addEventListener("input", function () {
    setMilestone(+this.value);
  });

  // Play / pause
  let playTimer = null;
  const PLAY_INTERVAL_MS = 900;

  playBtn.addEventListener("click", function () {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
      playBtn.textContent = "▶";
      playBtn.classList.remove("playing");
    } else {
      // If already at end, restart from 0
      if (selectedMilestone >= maxMilestone) setMilestone(0);
      playBtn.textContent = "⏸";
      playBtn.classList.add("playing");
      playTimer = setInterval(() => {
        const next = selectedMilestone + 1;
        if (next > maxMilestone) {
          clearInterval(playTimer);
          playTimer = null;
          playBtn.textContent = "▶";
          playBtn.classList.remove("playing");
        } else {
          setMilestone(next);
        }
      }, PLAY_INTERVAL_MS);
    }
  });

  // -------------------------------
  // Init
  // -------------------------------
  computeLayout();
  drawBaseGrid();
  redraw();
});

// =====================================================
// GRID LAYOUT
// =====================================================
function computeLayout() {

  const maxCol = d3.max(barakhadiCells, d => d.col);
  const usableWidth = svgWidth - margin.left - margin.right;

  const blockWidth =
    (maxCol + 1) * layout.cellSize + BLOCK_GAP;

  layout.blocksPerRow = Math.floor(usableWidth / blockWidth) || 1;
}

// =====================================================
// DRAW BASE GRID (ONCE)
// =====================================================
function drawBaseGrid() {

  svg.selectAll(".cell").remove();

  svg.selectAll(".cell")
    .data(barakhadiCells, d => `${d.row}-${d.col}`)
    .enter()
    .append("g")
    .attr("class", "cell")
    .attr("transform", d => {

      const blockIndex = Math.floor(d.row / ROWS_PER_BLOCK);
      const rowInBlock = d.row % ROWS_PER_BLOCK;

      const blockCol = blockIndex % layout.blocksPerRow;
      const blockRow = Math.floor(blockIndex / layout.blocksPerRow);

      const x =
        layout.offsetX +
        blockCol * ((layout.cellSize * (d3.max(barakhadiCells, c => c.col) + 1)) + BLOCK_GAP) +
        d.col * layout.cellSize;

      const y =
        layout.offsetY +
        blockRow * (ROWS_PER_BLOCK * layout.cellSize + BLOCK_GAP) +
        rowInBlock * layout.cellSize;

      return `translate(${x}, ${y})`;
    })
    .each(function (d) {

      const g = d3.select(this);

      g.append("rect")
        .attr("width", layout.cellSize - 2)
        .attr("height", layout.cellSize - 2)
        .attr("rx", 5)
        .attr("fill", "#E0E0E0");

      g.append("text")
        .attr("x", (layout.cellSize - 2) / 2)
        .attr("y", (layout.cellSize - 2) / 2)
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .style("font-size", `${layout.cellSize * 0.45}px`)
        .text(d.character);
    });
}

// =====================================================
// REDRAW (CORE LOGIC)
// =====================================================
function redraw() {

  const cells = svg.selectAll(".cell rect");

  if (viewMode === "single") {

    d3.select("#userSelect").property("disabled", false);

    const userData = fullData.filter(d => d.userid === currentUser);

    cells
      .transition()
      .duration(transitionMs)
      .attr("fill", d => {
        const match = userData.find(x => x.character === d.character);
        return match ? singleColor(match) : "#E0E0E0";
      });

  } else {

    d3.select("#userSelect").property("disabled", true);

    const grouped = d3.group(fullData, d => d.character);

    cells
      .transition()
      .duration(transitionMs)
      .attr("fill", d => {

        const rows = grouped.get(d.character);
        if (!rows) return "#E0E0E0";

        const total = rows.length;
        const acquiredCount = rows.filter(r =>
          r.acquired_milestone !== null &&
          r.acquired_milestone <= selectedMilestone
        ).length;

        if (acquiredCount === 0) return "#E0E0E0";
        return d3.interpolateGreens(acquiredCount / total);
      });
  }
}