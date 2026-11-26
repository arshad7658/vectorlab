// @ts-check
const { test, expect } = require('@playwright/test');

const MODULES = [
  { name: 'mirrors', cardTestId: 'card-mirrors', path: '/mirrors/index.html' },
  { name: 'projectile', cardTestId: 'card-projectile', path: '/projectile/index.html' },
  { name: 'circuits', cardTestId: 'card-circuits', path: '/circuits/index.html' },
  { name: 'refraction', cardTestId: 'card-refraction', path: '/refraction/index.html' },
];

function attachErrorListeners(page) {
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(String(err));
  });
  return { consoleErrors, pageErrors };
}

test.describe('VectorLab Hub & Navigation', () => {
  test('Hub displays all 4 module cards, QA report link, and round-trips via <- HUB', async ({ page }) => {
    const { consoleErrors, pageErrors } = attachErrorListeners(page);
    await page.goto('/index.html');

    await expect(page.getByTestId('qa-report-link')).toBeVisible();
    await expect(page.getByTestId('qa-report-link')).toHaveAttribute('href', './qa-report/index.html');

    for (const mod of MODULES) {
      const card = page.getByTestId(mod.cardTestId);
      await expect(card).toBeVisible();
      await card.click();
      await expect(page).toHaveURL(new RegExp(`/${mod.name}(?:/index\\.html)?$`));

      const hubLink = page.getByTestId('nav-hub');
      await expect(hubLink).toBeVisible();
      await hubLink.click();
      await expect(page).toHaveURL(/\/(?:index\.html)?$/);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('Zero Console & Runtime Errors Across All Pages', () => {
  for (const route of ['/index.html', ...MODULES.map((m) => m.path)]) {
    test(`${route} loads with 0 console.error and 0 pageerror`, async ({ page }) => {
      const { consoleErrors, pageErrors } = attachErrorListeners(page);
      await page.goto(route);
      await page.waitForTimeout(150);
      expect(consoleErrors).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe('Physics Ground Truth & Edge Cases', () => {
  test('Module 01 (Mirrors): Cartesian signs & u = f infinity handling without NaN', async ({ page }) => {
    await page.goto('/mirrors/index.html');

    // Default Concave mirror: u < 0, f < 0
    let state = await page.evaluate(() => window.__VECTOR_STATE__);
    expect(state.mirrorType).toBe('concave');
    expect(state.params.u).toBeLessThan(0);
    expect(state.params.f).toBeLessThan(0);
    expect(Number.isNaN(state.groundTruth.v)).toBe(false);

    // Convex mirror: f > 0, u < 0
    await page.getByTestId('mirror-select').selectOption('convex');
    state = await page.evaluate(() => window.__VECTOR_STATE__);
    expect(state.mirrorType).toBe('convex');
    expect(state.params.f).toBeGreaterThan(0);
    expect(state.params.u).toBeLessThan(0);

    // Concave u = f singularity: |u| = |f| = 15
    await page.getByTestId('mirror-select').selectOption('concave');
    await page.locator('#input-f-num').fill('15');
    await page.locator('#input-f-num').dispatchEvent('change');
    await page.locator('#input-u-num').fill('15');
    await page.locator('#input-u-num').dispatchEvent('change');

    const infCheck = await page.evaluate(() => {
      const gt = window.__VECTOR_STATE__.groundTruth;
      return {
        isInf: gt.v === Infinity,
        nanV: Number.isNaN(gt.v),
        nanM: Number.isNaN(gt.m),
        nanHi: Number.isNaN(gt.hi),
      };
    });
    expect(infCheck.isInf).toBe(true);
    expect(infCheck.nanV).toBe(false);
    expect(infCheck.nanM).toBe(false);
    expect(infCheck.nanHi).toBe(false);
  });

  test('Module 02 (Projectile): Analytical T, Hmax, R and playback speed toggle', async ({ page }) => {
    await page.goto('/projectile/index.html');

    const state = await page.evaluate(() => window.__VECTOR_STATE__);
    const { u, angleDeg, g, groundTruth } = state;
    const rad = (angleDeg * Math.PI) / 180;
    const expectedT = (2 * u * Math.sin(rad)) / g;
    const expectedH = (u * Math.sin(rad)) ** 2 / (2 * g);
    const expectedR = (u * u * Math.sin(2 * rad)) / g;

    expect(groundTruth.T).toBeCloseTo(expectedT, 3);
    expect(groundTruth.H).toBeCloseTo(expectedH, 3);
    expect(groundTruth.R).toBeCloseTo(expectedR, 3);

    // Speed toggle: 1.0x -> 0.5x -> 0.25x -> 1.0x
    expect(state.speedMultiplier).toBe(1.0);
    await page.getByTestId('btn-slowmo').click();
    expect((await page.evaluate(() => window.__VECTOR_STATE__)).speedMultiplier).toBe(0.5);
    await page.getByTestId('btn-slowmo').click();
    expect((await page.evaluate(() => window.__VECTOR_STATE__)).speedMultiplier).toBe(0.25);
    await page.getByTestId('btn-slowmo').click();
    expect((await page.evaluate(() => window.__VECTOR_STATE__)).speedMultiplier).toBe(1.0);
  });

  test('Module 03 (Circuits): Series, Parallel, Mixed math and OPEN vs CLOSED switch', async ({ page }) => {
    await page.goto('/circuits/index.html');

    // Series (R1 + R2)
    await page.getByTestId('topology-select').selectOption('Series');
    let state = await page.evaluate(() => window.__VECTOR_STATE__);
    const { E, r, R1, R2, R3 } = state.params;
    expect(state.switchClosed).toBe(true);
    expect(state.groundTruth.R_ext).toBeCloseTo(R1 + R2, 4);
    expect(state.groundTruth.I).toBeCloseTo(E / (state.groundTruth.R_ext + r), 4);
    expect(state.groundTruth.V).toBeCloseTo(E - state.groundTruth.I * r, 4);

    // Parallel
    await page.getByTestId('topology-select').selectOption('Parallel');
    state = await page.evaluate(() => window.__VECTOR_STATE__);
    const expectedPar = 1 / (1 / R1 + 1 / R2);
    expect(state.groundTruth.R_ext).toBeCloseTo(expectedPar, 4);

    // Mixed: R1 + (R2 || R3)
    await page.getByTestId('topology-select').selectOption('Mixed');
    state = await page.evaluate(() => window.__VECTOR_STATE__);
    const expectedMixed = R1 + 1 / (1 / R2 + 1 / R3);
    expect(state.groundTruth.R_ext).toBeCloseTo(expectedMixed, 4);

    // Switch OPEN: I = 0, V = E
    await page.getByTestId('switch-toggle').click();
    state = await page.evaluate(() => window.__VECTOR_STATE__);
    expect(state.switchClosed).toBe(false);
    expect(state.groundTruth.I).toBe(0);
    expect(state.groundTruth.V).toBeCloseTo(E, 4);
  });

  test('Module 04 (Refraction): Convex/Concave u=-f infinity and Prism Snell + TIR without NaN', async ({ page }) => {
    await page.goto('/refraction/index.html');

    // Convex lens u = -f singularity (|u| = |f| = 15)
    await page.locator('#sb-f-slider').fill('15');
    await page.locator('#sb-f-slider').dispatchEvent('input');
    await page.locator('#sb-u-slider').fill('15');
    await page.locator('#sb-u-slider').dispatchEvent('input');

    await expect(page.locator('#telemetry')).toContainText('AT INFINITY');
    const lensInf = await page.evaluate(() => {
      const s = window.__VECTOR_STATE__;
      const r = lensCalc(s.params.fMag, s.params.uMag, s.params.ho, true);
      return { systemType: s.systemType, isInf: r.v === Infinity, isNaN: Number.isNaN(r.v) };
    });
    expect(lensInf.systemType).toBe('convex');
    expect(lensInf.isInf).toBe(true);
    expect(lensInf.isNaN).toBe(false);

    // Concave lens: virtual & erect, v < 0
    await page.getByTestId('system-select').selectOption('concave');
    await expect(page.locator('#telemetry')).toContainText('VIRTUAL & ERECT');
    const concaveRes = await page.evaluate(() => {
      const s = window.__VECTOR_STATE__;
      return lensCalc(s.params.fMag, s.params.uMag, s.params.ho, false);
    });
    expect(concaveRes.v).toBeLessThan(0);
    expect(concaveRes.m).toBeGreaterThan(0);

    // Triangular Prism: normal emergence + TIR boundary (A=60, n=1.5, i=20)
    await page.getByTestId('system-select').selectOption('prism');
    const prismNorm = await page.evaluate(() => {
      const s = window.__VECTOR_STATE__;
      return { p: s.params, r: prismCalc(s.params.A, s.params.n, s.params.i) };
    });
    expect(prismNorm.r.tir).toBe(false);
    expect(prismNorm.r.delta_deg).toBeCloseTo(
      prismNorm.p.i + prismNorm.r.e_deg - prismNorm.p.A,
      3
    );

    await page.locator('#sb-A-slider').fill('60');
    await page.locator('#sb-A-slider').dispatchEvent('input');
    await page.locator('#sb-n-slider').fill('1.5');
    await page.locator('#sb-n-slider').dispatchEvent('input');
    await page.locator('#sb-i-slider').fill('20');
    await page.locator('#sb-i-slider').dispatchEvent('input');

    await expect(page.locator('#telemetry')).toContainText('TIR');
    const prismTir = await page.evaluate(() => {
      const s = window.__VECTOR_STATE__;
      const r = prismCalc(s.params.A, s.params.n, s.params.i);
      return {
        tir: r.tir,
        nanR1: Number.isNaN(r.r1_deg),
        nanR2: Number.isNaN(r.r2_deg),
        e_deg: r.e_deg,
      };
    });
    expect(prismTir.tir).toBe(true);
    expect(prismTir.nanR1).toBe(false);
    expect(prismTir.nanR2).toBe(false);
    expect(prismTir.e_deg).toBeNull();
  });
});

test.describe('Exam Mode Anti-Spoiler & Tolerance Grading', () => {
  test('Module 01 (Mirrors): Lock, masking, empty check, PASS, FAIL, and SIGN CONVENTION ERROR', async ({ page }) => {
    await page.goto('/mirrors/index.html');
    await page.getByTestId('mode-exam').click();

    await expect(page.locator('#input-f-num')).toBeDisabled();
    await expect(page.locator('#tel-v')).toContainText('--');

    // Empty submission
    await page.getByTestId('submit-exam').click();
    await expect(page.getByTestId('grade-status-v')).toContainText('INVALID INPUT');

    const gt = (await page.evaluate(() => window.__VECTOR_STATE__)).groundTruth;

    // Sign convention error on v (right magnitude, wrong sign)
    await page.getByTestId('input-v').fill(String(-gt.v));
    await page.getByTestId('input-m').fill(String(gt.m));
    await page.getByTestId('input-hi').fill(String(gt.hi));
    await page.getByTestId('submit-exam').click();
    await expect(page.locator('#grade-sign-v')).toBeVisible();
    await expect(page.locator('#grade-sign-v')).toContainText('SIGN CONVENTION ERROR');

    // Out-of-tolerance FAIL
    await page.getByTestId('input-v').fill(String(gt.v * 1.5));
    await page.getByTestId('submit-exam').click();
    await expect(page.getByTestId('grade-status-v')).toContainText('FAIL');

    // Within +-1.5% PASS
    await page.getByTestId('input-v').fill(String(gt.v * 1.005));
    await page.getByTestId('submit-exam').click();
    await expect(page.getByTestId('grade-status-v')).toContainText('PASS');
  });

  test('Module 02 (Projectile): Anti-spoiler banner, masking, empty validation, PASS and FAIL', async ({ page }) => {
    await page.goto('/projectile/index.html');
    await page.getByTestId('mode-exam').click();

    await expect(page.getByTestId('exam-anti-spoiler-banner')).toBeVisible();
    await expect(page.getByTestId('input-u')).toBeDisabled();
    await expect(page.getByTestId('analytical-summary')).toBeHidden();

    // Empty submission
    await page.getByTestId('submit-exam').click();
    await expect(page.getByTestId('error-T')).toBeVisible();

    const gt = (await page.evaluate(() => window.__VECTOR_STATE__)).groundTruth;

    // FAIL outside tolerance
    await page.getByTestId('input-T').fill(String((gt.T * 1.3).toFixed(2)));
    await page.getByTestId('input-H').fill(String(gt.H.toFixed(2)));
    await page.getByTestId('input-R').fill(String(gt.R.toFixed(2)));
    await page.getByTestId('submit-exam').click();
    await expect(page.getByTestId('grade-status-T')).toContainText('FAIL');

    // PASS within +-1.5%
    await page.getByTestId('input-T').fill(String((gt.T * 1.005).toFixed(2)));
    await page.getByTestId('submit-exam').click();
    await expect(page.getByTestId('grade-status-T')).toContainText('PASS');
  });

  test('Module 03 (Circuits): Lock, masking, empty validation, PASS and FAIL', async ({ page }) => {
    await page.goto('/circuits/index.html');
    await page.getByTestId('mode-exam').click();

    await expect(page.locator('#slider-E')).toBeDisabled();
    await expect(page.locator('#tel-current')).toContainText('--');

    // Empty submission
    await page.getByTestId('submit-exam').click();
    await expect(page.locator('#exam-validation-msg')).toContainText('Please enter valid');

    const gt = (await page.evaluate(() => window.__VECTOR_STATE__)).groundTruth;

    // FAIL outside tolerance
    await page.getByTestId('input-R').fill(String((gt.R_ext * 1.5).toFixed(2)));
    await page.getByTestId('input-I').fill(String(gt.I.toFixed(2)));
    await page.getByTestId('input-V').fill(String(gt.V.toFixed(2)));
    await page.getByTestId('submit-exam').click();
    await expect(page.getByTestId('grade-status-R')).toContainText('FAIL');

    // PASS within +-1.5%
    await page.getByTestId('input-R').fill(String((gt.R_ext * 1.005).toFixed(2)));
    await page.getByTestId('submit-exam').click();
    await expect(page.getByTestId('grade-status-R')).toContainText('PASS');
  });

  test('Module 04 (Refraction): Masking, empty validation, PASS, FAIL, and SIGN CONVENTION ERROR', async ({ page }) => {
    await page.goto('/refraction/index.html');
    await page.getByTestId('mode-exam').click();

    await expect(page.locator('#telemetry')).toContainText('--.--');

    // Empty submission
    await page.locator('.submit-btn').click();
    await expect(page.locator('#grade-result')).toContainText('No answer provided');

    // Cycle new-question if prism happens to be selected so we can test lens sign convention too
    let state = await page.evaluate(() => window.__VECTOR_STATE__);
    let guard = 0;
    while (state.systemType === 'prism' && guard < 10) {
      await page.getByTestId('new-question').click();
      state = await page.evaluate(() => window.__VECTOR_STATE__);
      guard++;
    }

    const gt = state.groundTruth;
    const vTruth = gt.v !== undefined ? gt.v : gt.r1;
    const secondTruth = gt.m !== undefined ? gt.m : gt.e;
    const thirdTruth = gt.hi !== undefined ? gt.hi : gt.delta;

    // Sign error on v (when lens)
    if (gt.v !== undefined) {
      await page.getByTestId('input-1').fill(String(-vTruth));
      await page.getByTestId('input-2').fill(String(secondTruth));
      await page.getByTestId('input-3').fill(String(thirdTruth));
      await page.locator('.submit-btn').click();
      await expect(page.locator('#grade-result')).toContainText('SIGN CONVENTION ERROR');
    }

    // FAIL outside tolerance
    await page.getByTestId('input-1').fill(String(vTruth * 2.0));
    await page.getByTestId('input-2').fill(String(secondTruth));
    await page.getByTestId('input-3').fill(String(thirdTruth));
    await page.locator('.submit-btn').click();
    await expect(page.locator('#grade-result')).toContainText('Incorrect');

    // PASS within tolerance
    await page.getByTestId('input-1').fill(String(vTruth * 1.005));
    await page.locator('.submit-btn').click();
    await expect(page.locator('#grade-result')).toContainText('Correct');
  });
});

test.describe('Mobile Viewport Audit (375x812)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const route of ['/index.html', ...MODULES.map((m) => m.path)]) {
    test(`${route} has zero horizontal overflow at 375x812`, async ({ page }) => {
      await page.goto(route);
      const dims = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(dims.scrollWidth).toBeLessThanOrEqual(dims.innerWidth);
    });
  }

  test('Refraction #telemetry children fit without horizontal clipping at 375x812', async ({ page }) => {
    await page.goto('/refraction/index.html');
    const clipCheck = await page.evaluate(() => {
      const tel = document.getElementById('telemetry');
      const telRect = tel.getBoundingClientRect();
      const children = Array.from(tel.children).map((el) => {
        const r = el.getBoundingClientRect();
        return {
          text: el.textContent.trim(),
          left: r.left,
          right: r.right,
          telLeft: telRect.left,
          telRight: telRect.right,
        };
      });
      return {
        scrollWidth: tel.scrollWidth,
        clientWidth: tel.clientWidth,
        children,
      };
    });

    expect(clipCheck.scrollWidth).toBeLessThanOrEqual(clipCheck.clientWidth + 1);
    for (const child of clipCheck.children) {
      expect(child.left).toBeGreaterThanOrEqual(child.telLeft - 1);
      expect(child.right).toBeLessThanOrEqual(child.telRight + 1);
      expect(child.right).toBeLessThanOrEqual(375);
    }
  });
});
