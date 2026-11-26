# VectorLab

VectorLab is a browser-based physics simulation and self-assessment tool designed for CBSE and ISC Class 10–12 students. It was built to bridge the gap between static textbook diagrams and classroom problem-solving, allowing students to observe how physical quantities behave in real time before testing their own numerical calculations.

- **Live Application:** [https://arshad7658.github.io/vectorlab/](https://arshad7658.github.io/vectorlab/)
- **Automated QA Report:** [https://arshad7658.github.io/vectorlab/qa-report/](https://arshad7658.github.io/vectorlab/qa-report/)

## Included Modules

1. **Reflection & Spherical Mirrors:** Demonstrates paraxial ray tracing for concave and convex mirrors using the New Cartesian Sign Convention, including image behavior at the focal point ($u = f$).
2. **Projectile Motion:** Visualizes two-dimensional kinematics by breaking motion into independent horizontal and vertical velocity components across adjustable launch angles, speeds, and playback rates.
3. **DC Circuits & Internal Resistance:** Models series, parallel, and mixed resistor networks alongside cell EMF, internal resistance, and open/closed switch states.
4. **Refraction, Lenses & Triangular Prism:** Covers image formation through thin converging and diverging lenses, as well as light deviation and Total Internal Reflection inside a triangular prism.

## Classroom & Study Modes

- **Explore Mode:** Students and teachers can adjust parameters freely to observe live ray diagrams, vector components, and circuit readings.
- **Exam Mode:** Locks interactive sliders and hides derived values so students can solve problems independently. Answers are checked within a $\pm 1.5\%$ tolerance and provide specific feedback if a student makes a sign-convention mistake.

## Technical Overview & Local Setup

The simulations are written in vanilla HTML5 Canvas, CSS, and JavaScript with no external runtime dependencies, making them lightweight enough to run offline or on classroom smart boards. End-to-end verification is handled via Playwright and GitHub Actions.

To run the project and test suite locally:

```bash
git clone [https://github.com/arshad7658/vectorlab.git](https://github.com/arshad7658/vectorlab.git)
cd vectorlab
npm install
npx playwright test
