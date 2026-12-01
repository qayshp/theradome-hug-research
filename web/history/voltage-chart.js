import {isUsableBatteryVoltage} from "./battery.js";

const ink = "#425757";
const grid = "#dfebe8";
const teal = "#146963";
const amber = "#9b510c";

function niceStep(interval) {
  const magnitude = 10 ** Math.floor(Math.log10(interval));
  return [1, 2, 2.5, 5, 10].find(step => step * magnitude >= interval) * magnitude;
}

function drawAxes(ctx, plot, x, y, first, last, voltageFloor, voltageCeiling, voltageStep) {
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("Finish voltage (V)", 0, 0);

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1;
  const tickCount = Math.round((voltageCeiling - voltageFloor) / voltageStep);
  for (let index = 0; index <= tickCount; index++) {
    const value = voltageFloor + index * voltageStep;
    const tickY = y(value);
    ctx.beginPath();
    ctx.moveTo(plot.left, tickY);
    ctx.lineTo(plot.right, tickY);
    ctx.stroke();
    ctx.fillText(value.toFixed(2), plot.left - 7, tickY);
  }

  const plotWidth = plot.right - plot.left;
  const tickSpacing = 58;
  const sessionStep = Math.max(1, Math.ceil(niceStep(Math.max(1, (last - first) * tickSpacing / plotWidth))));
  const ticks = [first];
  for (let number = Math.ceil(first / sessionStep) * sessionStep; number < last; number += sessionStep) {
    if (x(number) - x(ticks.at(-1)) >= tickSpacing && x(last) - x(number) >= tickSpacing) {
      ticks.push(number);
    }
  }
  if (last !== first && plotWidth >= tickSpacing) ticks.push(last);

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const number of ticks) {
    ctx.fillText(String(number), x(number), plot.bottom + 8);
  }
  ctx.fillText("Treatment number", (plot.left + plot.right) / 2, plot.bottom + 28);
}

function drawPoints(ctx, points, plotWidth) {
  ctx.strokeStyle = teal;
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  let previousSession;
  for (const {x, y, row} of points) {
    if (row.session_number === previousSession + 1) {
      ctx.lineTo(x, y);
    } else {
      ctx.moveTo(x, y);
    }
    previousSession = row.session_number;
  }
  ctx.stroke();

  const pointRadius = points.length > plotWidth / 7 ? 1.5 : 2.75;
  for (const {x, y, rise} of points) {
    ctx.beginPath();
    if (rise?.kind === "top-up") {
      ctx.fillStyle = amber;
      ctx.moveTo(x, y - 5.5);
      ctx.lineTo(x + 5.5, y);
      ctx.lineTo(x, y + 5.5);
      ctx.lineTo(x - 5.5, y);
      ctx.closePath();
      ctx.fill();
    } else if (rise?.kind === "charge") {
      ctx.arc(x, y, 5, 0, 2 * Math.PI);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.strokeStyle = teal;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = teal;
      ctx.arc(x, y, pointRadius, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

// Positions are in CSS pixels measured from the canvas's top-left corner.
export function drawVoltageChart(canvas, rows, rises = []) {
  const {width, height} = canvas.getBoundingClientRect();
  if (width < 96 || height < 100) return [];
  const pixelRatio = canvas.ownerDocument.defaultView.devicePixelRatio || 1;
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const readings = [];
  let minimum = Infinity;
  let maximum = -Infinity;
  for (const row of rows) {
    const voltage = row.battery_voltage_v;
    if (!isUsableBatteryVoltage(voltage)) continue;
    readings.push(row);
    minimum = Math.min(minimum, voltage);
    maximum = Math.max(maximum, voltage);
  }
  if (!readings.length) {
    ctx.font = "14px system-ui, sans-serif";
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("No battery readings in this view", width / 2, height / 2, width);
    return [];
  }

  const plot = {left: 38, right: width - 18, top: 24, bottom: height - 48};
  const first = readings[0].session_number;
  const last = readings.at(-1).session_number;
  const voltageStep = niceStep(Math.max(0.4, maximum - minimum + 0.12) / 4);
  const voltageFloor = Math.floor((minimum - 0.05) / voltageStep) * voltageStep;
  const voltageCeiling = Math.ceil((maximum + 0.05) / voltageStep) * voltageStep;
  const plotWidth = plot.right - plot.left;
  const x = number => first === last
    ? (plot.left + plot.right) / 2
    : plot.left + (number - first) / (last - first) * plotWidth;
  const y = voltage => plot.bottom - (voltage - voltageFloor) / (voltageCeiling - voltageFloor) * (plot.bottom - plot.top);
  drawAxes(ctx, plot, x, y, first, last, voltageFloor, voltageCeiling, voltageStep);

  const marks = new Map(rises.map(rise => [rise.session, rise]));
  const points = readings.map(row => ({
    x: x(row.session_number), y: y(row.battery_voltage_v), row, rise: marks.get(row.session_number),
  }));
  drawPoints(ctx, points, plotWidth);
  return points;
}
