"""
Pure computation module for ODE visualization.
Returns raw data suitable for JSON serialization - no display or HTML output.
"""

from __future__ import annotations

import re
import colorsys
import numpy as np
from scipy.integrate import odeint


_ALLOWED_MATH = {
    "sin": np.sin,
    "cos": np.cos,
    "tan": np.tan,
    "exp": np.exp,
    "log": np.log,
    "sqrt": np.sqrt,
    "abs": np.abs,
    "sign": np.sign,
    "minimum": np.minimum,
    "maximum": np.maximum,
    "pi": np.pi,
    "e": np.e,
}


def _preprocess_expr(expr: str) -> str:
    """Preprocess expression to handle implicit multiplication (e.g., 5x -> 5*x)."""
    expr = re.sub(r'(\d)([xy])', r'\1*\2', expr)
    expr = re.sub(r'\)([xy])', r')*\1', expr)
    expr = re.sub(r'([xy])\(', r'\1*(', expr)
    expr = re.sub(r'([xy])([xy])', r'\1*\2', expr)
    return expr


def eval_expr(expr: str, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Evaluate a user expression on the (x, y) grid with a restricted environment."""
    expr = _preprocess_expr(expr)
    env = {"x": x, "y": y, "np": np, **_ALLOWED_MATH}
    val = eval(expr, {"__builtins__": {}}, env)  # noqa: S307
    val = np.asarray(val, dtype=float)
    if val.shape == ():
        val = np.full_like(x, val)
    return val


def compute_field(x: np.ndarray, y: np.ndarray, dx_expr: str, dy_expr: str) -> tuple[np.ndarray, np.ndarray]:
    """Return (dx/dt, dy/dt) on a grid."""
    dx = eval_expr(dx_expr, x, y)
    dy = eval_expr(dy_expr, x, y)
    if dx.shape != x.shape or dy.shape != y.shape:
        raise ValueError(
            f"Expressions must evaluate to the same shape as x/y grid. "
            f"Got dx{dx.shape}, dy{dy.shape}, grid{x.shape}."
        )
    return dx, dy


def compute_2d_field_data(dx_expr: str, dy_expr: str, xlim: list, ylim: list, n: int = 25) -> dict:
    """
    Compute 2D vector field data.
    Returns raw arrays ready for JSON serialization.
    """
    x = np.linspace(xlim[0], xlim[1], n)
    y = np.linspace(ylim[0], ylim[1], n)
    X, Y = np.meshgrid(x, y)
    
    U, V = compute_field(X, Y, dx_expr=dx_expr, dy_expr=dy_expr)
    
    return {
        'type': '2d',
        'grid': {
            'x': X.tolist(),
            'y': Y.tolist(),
        },
        'vectors': {
            'u': U.tolist(),
            'v': V.tolist(),
        },
        'xlim': xlim,
        'ylim': ylim,
        'dx_expr': dx_expr,
        'dy_expr': dy_expr,
    }


def solve_trajectories(dx_expr: str, dy_expr: str, initial_conditions: list, t_span: tuple, max_bound: float = 50) -> list:
    """Solve ODE for multiple initial conditions with stability checks."""
    def ode_system(state, t):
        x, y = state
        dxdt = eval_expr(dx_expr, np.array(x), np.array(y))
        dydt = eval_expr(dy_expr, np.array(x), np.array(y))
        return [float(dxdt), float(dydt)]

    t = np.linspace(t_span[0], t_span[1], 1000)
    trajectories = []
    
    for ic in initial_conditions:
        try:
            sol = odeint(ode_system, ic, t, rtol=1e-6, atol=1e-8, mxstep=5000)
            
            # Find where trajectory stays in bounds
            in_bounds = (np.abs(sol[:, 0]) <= max_bound) & (np.abs(sol[:, 1]) <= max_bound) & ~np.isnan(sol).any(axis=1)
            
            if not np.any(in_bounds):
                continue
            
            # Find the last valid index (truncate at boundary)
            valid_indices = np.where(in_bounds)[0]
            # Find first contiguous segment from start
            if valid_indices[0] != 0:
                continue
            
            # Find where continuity breaks
            breaks = np.where(np.diff(valid_indices) > 1)[0]
            if len(breaks) > 0:
                end_idx = valid_indices[breaks[0]] + 1
            else:
                end_idx = valid_indices[-1] + 1
            
            # Need at least 10 points for a meaningful trajectory
            if end_idx < 10:
                continue
            
            trajectories.append({
                't': t[:end_idx].tolist(),
                'x': sol[:end_idx, 0].tolist(),
                'y': sol[:end_idx, 1].tolist(),
                'ic': ic,
            })
        except:
            continue
    
    return trajectories


def compute_single_trajectory(dx_expr: str, dy_expr: str, x0: float, y0: float) -> dict | None:
    """
    Compute a full trajectory curve passing through the given point.
    Integrates both forward and backward in time to get the complete orbit.
    Returns trajectory data or None if invalid.
    """
    # Compute forward trajectory (t: 0 to 10)
    forward_traj = solve_trajectories(dx_expr, dy_expr, [[x0, y0]], (0, 10), max_bound=50)

    # Compute backward trajectory (t: 0 to -10)
    backward_traj = solve_trajectories(dx_expr, dy_expr, [[x0, y0]], (0, -10), max_bound=50)

    if not forward_traj and not backward_traj:
        return None

    # Combine backward + forward trajectories
    t_combined = []
    x_combined = []
    y_combined = []

    # Add backward trajectory (reversed, excluding the starting point to avoid duplication)
    if backward_traj:
        bt = backward_traj[0]
        # Reverse and exclude the first point (t=0)
        t_combined = bt['t'][:0:-1]  # Reverse, skip first
        x_combined = bt['x'][:0:-1]
        y_combined = bt['y'][:0:-1]

    # Add forward trajectory (including starting point)
    if forward_traj:
        ft = forward_traj[0]
        t_combined.extend(ft['t'])
        x_combined.extend(ft['x'])
        y_combined.extend(ft['y'])

    # If we only have one direction, use that
    if not t_combined:
        if forward_traj:
            traj = forward_traj[0]
        else:
            traj = backward_traj[0]
    else:
        traj = {
            't': t_combined,
            'x': x_combined,
            'y': y_combined,
            'ic': [x0, y0]
        }

    # Generate a random but consistent color based on starting point
    hue = (abs(hash(f"{x0:.4f},{y0:.4f}")) % 1000) / 1000
    rgb = colorsys.hsv_to_rgb(hue, 0.75, 0.85)
    traj['color'] = f'rgb({int(rgb[0]*255)}, {int(rgb[1]*255)}, {int(rgb[2]*255)})'

    return traj


def compute_3d_trajectories_data(dx_expr: str, dy_expr: str, custom_ics: list | None = None) -> dict:
    """
    Compute 3D trajectory data.
    Returns raw trajectory data ready for JSON serialization.

    Args:
        dx_expr: Expression for dx/dt
        dy_expr: Expression for dy/dt
        custom_ics: Optional list of [x0, y0] initial conditions. If None, uses defaults.
    """
    if custom_ics is not None and len(custom_ics) > 0:
        initial_conditions = custom_ics
    else:
        # Default initial conditions
        np.random.seed(42)
        initial_conditions = []

        # Grid of starting points for better coverage
        for x0 in [-2, 0, 2]:
            for y0 in [-5, 0, 5]:
                initial_conditions.append([x0, y0])

        # Additional random points
        for _ in range(5):
            x0 = np.random.uniform(-4, 4)
            y0 = np.random.uniform(-8, 10)
            initial_conditions.append([x0, y0])

    trajectories = solve_trajectories(dx_expr, dy_expr, initial_conditions, (0, 10), max_bound=50)
    
    # Generate colors
    num_traj = len(trajectories)
    for i, traj in enumerate(trajectories):
        hue = i / num_traj if num_traj > 0 else 0
        rgb = colorsys.hsv_to_rgb(hue, 0.8, 0.9)
        traj['color'] = f'rgb({int(rgb[0]*255)}, {int(rgb[1]*255)}, {int(rgb[2]*255)})'
    
    return {
        'type': '3d',
        'trajectories': trajectories,
        'dx_expr': dx_expr,
        'dy_expr': dy_expr,
    }


# Example ODE systems
EXAMPLE_SYSTEMS = [
    {
        'name': 'Simple Flow',
        'dx': 'y',
        'dy': '0',
        'description': 'Horizontal flow with constant y'
    },
    {
        'name': 'Harmonic Oscillator',
        'dx': 'y',
        'dy': '-x',
        'description': 'Circular orbits around the origin'
    },
    {
        'name': 'Damped Oscillator',
        'dx': 'y',
        'dy': '-x - 0.5*y',
        'description': 'Spiral inward to origin'
    },
    {
        'name': 'Lotka-Volterra',
        'dx': 'x*(1-x) - x*y',
        'dy': '0.5*x*y - y',
        'description': 'Predator-prey dynamics'
    },
    {
        'name': 'Lotka-Volterra (Classic)',
        'dx': 'x - x*y',
        'dy': '-y + x*y',
        'description': 'Classic predator-prey model'
    },
    {
        'name': 'Saddle Point',
        'dx': 'x',
        'dy': '-y',
        'description': 'Unstable equilibrium at origin'
    },
    {
        'name': 'Stable Node',
        'dx': '-x',
        'dy': '-2*y',
        'description': 'All trajectories converge to origin'
    },
    {
        'name': 'Van der Pol',
        'dx': 'y',
        'dy': '(1-x**2)*y - x',
        'description': 'Self-sustained oscillations'
    },
    {
        'name': 'Nonlinear Pendulum',
        'dx': 'y',
        'dy': '-sin(x)',
        'description': 'Pendulum with nonlinear restoring force'
    }
]

