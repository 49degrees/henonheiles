// The Hamiltonian model itself. Phase 1 exposes the exact potential, the
// harmonic splitting and the Hamilton vector field; Phase 2 adds the Yoshida
// fourth-order symplectic integrator, the energy-drift readout and the
// click-to-launch orbit on top of these functions. No trajectory is drawn in
// Phase 1, and nothing here replaces the geometry module.

export const HARMONIC_ENERGY_J = 'J';

export function harmonicEnergy({ x, y, px, py }) {
  return (px * px + py * py + x * x + y * y) / 2;
}

export function cubicPotential(x, y) {
  return x * x * y - (y * y * y) / 3;
}

export function hamiltonian({ x, y, px, py }) {
  return harmonicEnergy({ x, y, px, py }) + cubicPotential(x, y);
}

// The conserved energy along a trajectory, as stated in Eq. (1): H = J + V3.
export function energy(state) {
  return hamiltonian(state);
}

// Hamilton's equations for V = (x² + y²)/2 + x²y − y³/3:
//   ẋ = p_x, ẏ = p_y, ṗ_x = −(x + 2xy), ṗ_y = −(y + x² − y²).
export function vectorField({ x, y, px, py }) {
  return {
    x: px,
    y: py,
    px: -(x + 2 * x * y),
    py: -(y + x * x - y * y),
  };
}
