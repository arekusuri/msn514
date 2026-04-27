# ODE Visualizer

![ODE Visualizer Screenshot](screenshot.png)

An interactive web app for visualizing 2D ordinary differential equation (ODE) systems as vector fields and phase portraits.

## Features

- **2D Vector Field** — quiver plot of dx/dt, dy/dt on a configurable grid
- **3D Phase Portrait** — trajectories plotted over time as (x, y, t) curves
- **Click-to-trace** — click anywhere on the 2D plot to add a trajectory through that point
- **9 built-in examples** — Harmonic Oscillator, Van der Pol, Lotka-Volterra, Nonlinear Pendulum, and more
- **Custom expressions** — enter any math expression using `x`, `y`, `sin`, `cos`, `exp`, `log`, `sqrt`, etc.

## Architecture

```
Frontend (React + Plotly.js)  <-->  Backend (Flask + NumPy/SciPy)
```

The Python backend handles all numerical computation and returns raw JSON arrays. The React frontend owns all visualization via Plotly.

## Getting Started

### Production

Builds the React frontend and serves everything from Flask on port 5000:

```bash
./run.sh
```

Then open http://localhost:5000

### Development

Runs Flask (port 5000) and React dev server (port 3000) concurrently with hot reload:

```bash
./run_dev.sh
```

Then open http://localhost:3000

## API

| Endpoint | Method | Description |
|---|---|---|
| `POST /api/plot` | POST | Compute 2D field or 3D trajectories |
| `POST /api/trajectory` | POST | Compute a single trajectory from a click point |
| `GET /api/examples` | GET | List built-in example systems |

### POST /api/plot

```json
{
  "dx": "y",
  "dy": "-x",
  "plotType": "2d",
  "xlim": [-5, 5],
  "ylim": [-5, 5],
  "n": 25
}
```

Set `plotType` to `"3d"` for phase portrait mode.

## Expression Syntax

Expressions support standard math with implicit multiplication:

- Variables: `x`, `y`
- Functions: `sin`, `cos`, `tan`, `exp`, `log`, `sqrt`, `abs`
- Constants: `pi`, `e`
- Implicit multiplication: `2x` → `2*x`, `xy` → `x*y`

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React 18, Plotly.js, KaTeX |
| Backend | Flask, NumPy, SciPy |

## Requirements

- Python 3.8+
- Node.js 16+
