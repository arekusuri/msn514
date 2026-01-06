"""
Vector field (phase plane) plotter for 2D autonomous ODEs:

    dx/dt = f(x, y)
    dy/dt = g(x, y)

You can change the ODE without editing code by passing expressions:

    python3 show_ode.py --dx "y" --dy "0"
    python3 show_ode.py --dx "y" --dy "-x"                              # harmonic oscillator
    python3 show_ode.py --dx "x*(1-x) - x*y" --dy "0.5*x*y - y"         # Lotka–Volterra-ish

Or use the wrapper script for shorter commands:

    ./ode y 0                                      # 2D vector field
    ./ode y -x                                     # 2D harmonic oscillator
    ./ode y -x --3d                                # 3D interactive trajectories
    ./ode "x*(1-x) - x*y" "0.5*x*y - y" --3d       # 3D Lotka–Volterra-ish

Expressions may use:
  - x, y (numpy arrays on a grid)
  - common numpy functions: sin, cos, tan, exp, log, sqrt, abs, sign, minimum, maximum
  - constants: pi, e
"""

from __future__ import annotations

import argparse
import numpy as np
import plotly.graph_objects as go
import plotly.figure_factory as ff
from scipy.integrate import odeint
from plotly.subplots import make_subplots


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
    import re
    # Insert * between number and variable: 5x -> 5*x, -5x -> -5*x
    expr = re.sub(r'(\d)([xy])', r'\1*\2', expr)
    # Insert * between closing paren and variable: )x -> )*x
    expr = re.sub(r'\)([xy])', r')*\1', expr)
    # Insert * between variable and opening paren: x( -> x*(
    expr = re.sub(r'([xy])\(', r'\1*(', expr)
    # Insert * between variables: xy -> x*y
    expr = re.sub(r'([xy])([xy])', r'\1*\2', expr)
    return expr


def _eval_expr(expr: str, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """Evaluate a user expression on the (x, y) grid with a restricted environment."""
    expr = _preprocess_expr(expr)
    env = {"x": x, "y": y, "np": np, **_ALLOWED_MATH}
    val = eval(expr, {"__builtins__": {}}, env)  # noqa: S307 (intentionally restricted eval)
    val = np.asarray(val, dtype=float)
    # Broadcast scalar to grid shape
    if val.shape == ():
        val = np.full_like(x, val)
    return val


def field(x: np.ndarray, y: np.ndarray, dx_expr: str, dy_expr: str) -> tuple[np.ndarray, np.ndarray]:
    """Return (dx/dt, dy/dt) on a grid."""
    dx = _eval_expr(dx_expr, x, y)
    dy = _eval_expr(dy_expr, x, y)
    if dx.shape != x.shape or dy.shape != y.shape:
        raise ValueError(
            f"Expressions must evaluate to the same shape as x/y grid. "
            f"Got dx{dx.shape}, dy{dy.shape}, grid{x.shape}."
        )
    return dx, dy


def _parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Plot a 2D autonomous ODE vector field.")
    p.add_argument("--dx", default="y", help='Expression for dx/dt in terms of x,y (default: "y").')
    p.add_argument("--dy", default="0", help='Expression for dy/dt in terms of x,y (default: "0").')
    p.add_argument("--xlim", nargs=2, type=float, default=[-5.0, 5.0], metavar=("XMIN", "XMAX"))
    p.add_argument("--ylim", nargs=2, type=float, default=[-5.0, 5.0], metavar=("YMIN", "YMAX"))
    p.add_argument("--n", type=int, default=25, help="Grid resolution per axis (default: 25).")
    p.add_argument("--out-html", default=None, help="Optional path to save an interactive HTML file.")
    p.add_argument("--no-show", action="store_true", help="Do not open the interactive window.")
    p.add_argument("--3d", dest="show_3d", action="store_true", help="Show 3D trajectory plot with time axis.")
    return p.parse_args()


def solve_trajectories(dx_expr: str, dy_expr: str, initial_conditions: list, t_span: tuple) -> list:
    """Solve ODE for multiple initial conditions with stability checks."""
    def ode_system(state, t):
        x, y = state
        dxdt = _eval_expr(dx_expr, np.array(x), np.array(y))
        dydt = _eval_expr(dy_expr, np.array(x), np.array(y))
        return [float(dxdt), float(dydt)]

    t = np.linspace(t_span[0], t_span[1], 1000)  # More time points for smoother curves
    trajectories = []
    for ic in initial_conditions:
        try:
            # Use tighter tolerances and more steps for stability
            sol = odeint(ode_system, ic, t, rtol=1e-6, atol=1e-8, mxstep=5000)

            # Check for numerical instability (values too large, negative for ecological models, or NaN)
            max_allowed = 100  # Reasonable bound for physical systems
            if np.any(np.isnan(sol)) or np.any(np.abs(sol) > max_allowed):
                continue  # Skip unstable trajectories

            trajectories.append((t, sol[:, 0], sol[:, 1]))
        except:
            # Skip if integration fails
            continue
    return trajectories


def main() -> None:
    args = _parse_args()

    if args.show_3d:
        # Create 3D trajectory plot with randomized initial conditions
        np.random.seed(42)  # For reproducibility
        initial_conditions = []

        # Random points in positive quadrant (good for Lotka-Volterra)
        for _ in range(12):
            x0 = np.random.uniform(0.2, 1.5)
            y0 = np.random.uniform(0.2, 1.5)
            initial_conditions.append([x0, y0])

        # Random points in all quadrants
        for _ in range(8):
            x0 = np.random.uniform(-2, 2)
            y0 = np.random.uniform(-2, 2)
            initial_conditions.append([x0, y0])

        # A few strategic points on axes
        initial_conditions.extend([
            [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]
        ])

        trajectories = solve_trajectories(args.dx, args.dy, initial_conditions, (0, 15))

        fig = go.Figure()

        # Generate color spectrum for many trajectories
        import colorsys
        num_traj = len(trajectories)
        colors = []
        for i in range(num_traj):
            hue = i / num_traj
            rgb = colorsys.hsv_to_rgb(hue, 0.8, 0.9)
            colors.append(f'rgb({int(rgb[0]*255)}, {int(rgb[1]*255)}, {int(rgb[2]*255)})')

        for i, (t, x_traj, y_traj) in enumerate(trajectories):
            # Add trajectory line with starting marker
            fig.add_trace(go.Scatter3d(
                x=x_traj, y=y_traj, z=t,
                mode='lines+markers',
                line=dict(width=3, color=colors[i]),
                marker=dict(
                    size=[8] + [0]*(len(t)-1),  # Only show marker at start point
                    color=colors[i],
                    symbol='circle'
                ),
                name=f'☑ IC: ({initial_conditions[i][0]:.1f}, {initial_conditions[i][1]:.1f})',
                hovertemplate=f'<b>IC: ({initial_conditions[i][0]:.1f}, {initial_conditions[i][1]:.1f})</b><br>' +
                              'x: %{x:.3f}<br>y: %{y:.3f}<br>t: %{z:.3f}<extra></extra>',
                legendgroup=f'group{i}',
                showlegend=True
            ))

        # Plotly typing stubs can make fig.data hard for type checkers; compute trace count safely.
        n_traces = len(fig.to_dict().get("data", []))

        # Calculate fixed axis ranges based on all trajectories to prevent rescaling
        all_x = np.concatenate([x_traj for _, x_traj, _ in trajectories])
        all_y = np.concatenate([y_traj for _, _, y_traj in trajectories])
        all_t = np.concatenate([t for t, _, _ in trajectories])

        x_range = [np.min(all_x) - 0.5, np.max(all_x) + 0.5]
        y_range = [np.min(all_y) - 0.5, np.max(all_y) + 0.5]
        t_range = [np.min(all_t), np.max(all_t)]

        # Add an invisible anchor trace to keep axes visible when all trajectories are hidden
        fig.add_trace(go.Scatter3d(
            x=[x_range[0], x_range[1]],
            y=[y_range[0], y_range[1]],
            z=[t_range[0], t_range[1]],
            mode='markers',
            marker=dict(size=0.001, opacity=0),
            showlegend=False,
            hoverinfo='skip'
        ))

        fig.update_layout(
            title={
                'text': f"3D Trajectories: $\\left\\{{\\begin{{array}}{{l}} \\dfrac{{dx}}{{dt}} = {args.dx} \\\\ \\dfrac{{dy}}{{dt}} = {args.dy} \\end{{array}}\\right.$",
                'x': 0.5,
                'xanchor': 'center',
                'font': {'size': 18}
            },
            scene=dict(
                xaxis=dict(title='$x$', range=x_range, autorange=False),
                yaxis=dict(title='$y$', range=y_range, autorange=False),
                zaxis=dict(title='$t$ (time)', range=t_range, autorange=False),
                camera=dict(eye=dict(x=1.5, y=1.5, z=1.3)),
                aspectmode='manual',  # Fixed aspect ratio
                aspectratio=dict(x=1, y=1, z=1.5)
            ),
            width=1200,
            height=800,
            template="plotly_white",
            font=dict(size=12),
            legend=dict(
                title=dict(text='<b>Initial Conditions</b>', font=dict(size=12)),
                itemclick='toggle',  # Click to toggle checkbox on/off
                itemdoubleclick='toggleothers',  # Double-click: show only this one
                itemsizing='constant',
                tracegroupgap=3,
                bgcolor='rgba(255, 255, 255, 0.95)',
                bordercolor='#333',
                borderwidth=2,
                x=1.02,
                y=0.85,  # Moved down to make room for "all" button above
                font=dict(size=11)
            ),
            hoverdistance=20,
            hovermode='closest',
            updatemenus=[
                dict(
                    type='buttons',
                    direction='right',  # Side by side
                    active=0,  # Start with "☑ all" active
                    x=1.02,
                    y=0.95,  # Above the legend
                    xanchor='left',
                    yanchor='top',
                    buttons=[
                        dict(
                            label='☑ all',
                            method='update',
                            args=[{'visible': [True] * n_traces + [True]}],
                        ),
                        dict(
                            label='☐ all',
                            method='update',
                            args=[{'visible': ['legendonly'] * n_traces + [True]}],
                        )
                    ],
                    bgcolor='rgba(255, 255, 255, 0.95)',
                    bordercolor='#333',
                    borderwidth=1,
                    font=dict(size=12, color='#000'),
                    pad=dict(l=5, r=5, t=3, b=3),
                    showactive=True  # Highlight the active button
                )
            ]
        )
    else:
        # Create 2D vector field plot
        # Grid in the (x, y) plane (phase plane)
        x = np.linspace(args.xlim[0], args.xlim[1], args.n)
        y = np.linspace(args.ylim[0], args.ylim[1], args.n)
        X, Y = np.meshgrid(x, y)

        U, V = field(X, Y, dx_expr=args.dx, dy_expr=args.dy)

        # Create quiver plot using plotly
        fig = ff.create_quiver(X, Y, U, V,
                              scale=0.3,
                              arrow_scale=0.3,
                              name='Vector Field',
                              line_width=1.5,
                              line_color='rgba(0, 100, 200, 0.7)')

        # Add zero lines
        fig.add_hline(y=0, line_width=1, line_color="lightgray")
        fig.add_vline(x=0, line_width=1, line_color="lightgray")

        # Add ODE system as a single annotation with curly brace
        fig.add_annotation(
            text=f"$\\left\\{{\\begin{{array}}{{l}} \\dfrac{{dx}}{{dt}} = {args.dx} \\\\ \\dfrac{{dy}}{{dt}} = {args.dy} \\end{{array}}\\right.$",
            xref="paper", yref="paper",
            x=0.5, y=1.12,
            xanchor="center", yanchor="middle",
            showarrow=False,
            font=dict(size=22),
            bgcolor="rgba(255, 255, 255, 0.9)",
            bordercolor="navy",
            borderwidth=2,
            borderpad=15
        )

        fig.update_layout(
            title={
                'text': "Vector Field for 2D Autonomous ODE",
                'x': 0.5,
                'xanchor': 'center',
                'font': {'size': 22}
            },
            xaxis=dict(
                title="$x$",
                range=[args.xlim[0], args.xlim[1]],
                constrain="domain"
            ),
            yaxis=dict(
                title="$y$",
                range=[args.ylim[0], args.ylim[1]],
                scaleanchor="x",
                scaleratio=1,
                constrain="domain"
            ),
            width=900,
            height=750,
            margin=dict(t=150),
            template="plotly_white",
            font=dict(size=14)
        )

    if args.out_html:
        fig.write_html(args.out_html, include_mathjax='cdn')

    if not args.no_show:
        fig.show()


if __name__ == "__main__":
    main()


