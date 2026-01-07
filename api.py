"""
Flask API for ODE visualization web service.
Returns raw computation data to the frontend - no Plotly/HTML generation on server.
"""

from __future__ import annotations

from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import os

from ode_compute import (
    compute_2d_field_data,
    compute_3d_trajectories_data,
    compute_single_trajectory,
    EXAMPLE_SYSTEMS,
)

app = Flask(__name__, static_folder='frontend/build', static_url_path='')
CORS(app)


@app.route('/api/plot', methods=['POST'])
def compute_plot():
    """
    API endpoint to compute ODE data.
    Returns raw numerical data - frontend handles visualization.
    """
    try:
        data = request.get_json()
        dx_expr = data.get('dx', 'y')
        dy_expr = data.get('dy', '0')
        plot_type = data.get('plotType', '2d')
        xlim = data.get('xlim', [-5.0, 5.0])
        ylim = data.get('ylim', [-5.0, 5.0])
        n = data.get('n', 25)
        initial_conditions = data.get('initialConditions', None)

        if plot_type == '3d':
            result = compute_3d_trajectories_data(dx_expr, dy_expr, custom_ics=initial_conditions)
        else:
            result = compute_2d_field_data(dx_expr, dy_expr, xlim, ylim, n)

        return jsonify({'success': True, 'data': result})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 400


@app.route('/api/trajectory', methods=['POST'])
def compute_trajectory():
    """
    Compute a single trajectory from a given starting point.
    """
    try:
        data = request.get_json()
        dx_expr = data.get('dx', 'y')
        dy_expr = data.get('dy', '0')
        x0 = data.get('x0', 0)
        y0 = data.get('y0', 0)

        result = compute_single_trajectory(dx_expr, dy_expr, x0, y0)
        
        if result:
            return jsonify({'success': True, 'data': result})
        else:
            return jsonify({'success': False, 'error': 'Trajectory diverges or is invalid'}), 400

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)}), 400


@app.route('/api/examples', methods=['GET'])
def get_examples():
    """Return example ODE systems."""
    return jsonify(EXAMPLE_SYSTEMS)


@app.route('/')
def serve():
    """Serve the React frontend."""
    return send_from_directory(app.static_folder, 'index.html')


@app.route('/<path:path>')
def serve_static(path):
    """Serve static files."""
    if os.path.exists(os.path.join(app.static_folder, path)):
        return send_from_directory(app.static_folder, path)
    return send_from_directory(app.static_folder, 'index.html')


if __name__ == '__main__':
    app.run(debug=True, port=5000)
