import { chromium } from 'playwright';
import { writeFileSync, mkdirSync, readFileSync } from 'fs';
import { resolve } from 'path';

const artifactsDir = '/opt/cursor/artifacts';
mkdirSync(artifactsDir, { recursive: true });

function checkImageNotBlank(path: string): boolean {
  const data = readFileSync(path);
  // Check if PNG has actual content (more than just headers)
  return data.length > 2000; // Reasonable threshold
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  
  const page = await context.newPage();
  
  // Add console logging
  page.on('console', msg => {
    if (msg.type() === 'log') {
      console.log('BROWSER:', msg.text());
    }
  });
  
  await page.goto('http://localhost:4173');
  await page.waitForTimeout(1000);
  
  console.log('\n=== NEAT RESULT TEST ===\n');
  
  // Get canvas position
  const canvasBox = await page.locator('#canvas').boundingBox();
  if (!canvasBox) throw new Error('Canvas not found');
  
  const cx = canvasBox.x + canvasBox.width / 2;
  const cy = canvasBox.y + canvasBox.height / 2;
  console.log('Canvas center:', cx.toFixed(0), cy.toFixed(0));
  
  // Step 1: Collapse shaft
  console.log('\n1. Collapse shaft');
  await page.screenshot({ path: resolve(artifactsDir, '01-step-collapse.png') });
  
  await page.mouse.move(cx, cy - 100);
  await page.mouse.down();
  await page.mouse.move(cx, cy, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  let hint = await page.textContent('#hint');
  console.log('   Hint after collapse:', hint);
  
  // Step 2: Fold panels (neat order: sequential)
  console.log('\n2. Fold panels (neat - sequential order)');
  await page.screenshot({ path: resolve(artifactsDir, '02-step-fold-start.png') });
  
  // Get the correct radius from the game
  const gameRadius = await page.evaluate(() => {
    const canvas = document.getElementById('canvas') as HTMLCanvasElement;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    return Math.min(w, h) * 0.3;
  });
  
  console.log('   Using game radius:', gameRadius.toFixed(0));
  
  for (let i = 0; i < 8; i++) {
    // Click at the midpoint of each panel for better hit detection
    const startAngle = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const endAngle = ((i + 1) / 8) * Math.PI * 2 - Math.PI / 2;
    const midAngle = (startAngle + endAngle) / 2;
    
    // Click at 65% of the outer radius to be safely inside each panel
    const clickRadius = gameRadius * 0.65;
    const x = cx + Math.cos(midAngle) * clickRadius;
    const y = cy + Math.sin(midAngle) * clickRadius;
    
    console.log(`   Panel ${i}: angle=${(midAngle * 180 / Math.PI).toFixed(0)}°, pos=(${x.toFixed(0)}, ${y.toFixed(0)})`);
    await page.mouse.click(x, y);
    await page.waitForTimeout(150);
    
    if (i === 2 || i === 7) {
      const screenshot = i === 2 ? '02-step-fold-progress.png' : '02-step-fold-complete.png';
      await page.screenshot({ path: resolve(artifactsDir, screenshot) });
    }
  }
  
  hint = await page.textContent('#hint');
  console.log('   Hint after all folds:', hint);
  await page.waitForTimeout(500);
  
  // Step 3: Wrap strap
  console.log('\n3. Wrap strap');
  hint = await page.textContent('#hint');
  console.log('   Current hint:', hint);
  await page.screenshot({ path: resolve(artifactsDir, '03-step-wrap.png') });
  
  // Circle gesture (need enough movement to reach 300+ degrees)
  await page.mouse.move(cx + 50, cy);
  await page.mouse.down();
  for (let angle = 0; angle < Math.PI * 4; angle += 0.1) {
    const x = cx + Math.cos(angle) * 50;
    const y = cy + Math.sin(angle) * 50;
    await page.mouse.move(x, y);
  }
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  // Step 4: Slide into sleeve
  console.log('\n4. Slide into sleeve');
  hint = await page.textContent('#hint');
  console.log('   Current hint:', hint);
  await page.screenshot({ path: resolve(artifactsDir, '04-step-slide.png') });
  
  await page.mouse.move(cx, cy + 150);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 100, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(1000);
  
  // Check result card
  console.log('\n5. Result card (neat)');
  const resultVisible = await page.isVisible('#result-card:not(.hidden)');
  console.log('   Result card visible:', resultVisible);
  
  if (!resultVisible) {
    throw new Error('Result card not visible after completing all steps!');
  }
  
  await page.screenshot({ path: resolve(artifactsDir, '05-result-neat-full.png'), fullPage: true });
  
  // Extract the result canvas
  const resultImageData = await page.evaluate(() => {
    const canvas = document.getElementById('result-canvas') as HTMLCanvasElement;
    console.log('Result canvas size:', canvas.width, 'x', canvas.height);
    return canvas.toDataURL('image/png');
  });
  
  const base64Data = resultImageData.replace(/^data:image\/png;base64,/, '');
  const exportedNeatPath = resolve(artifactsDir, 'exported-result-neat.png');
  writeFileSync(exportedNeatPath, Buffer.from(base64Data, 'base64'));
  
  if (!checkImageNotBlank(exportedNeatPath)) {
    throw new Error('Exported neat result PNG is blank or too small!');
  }
  console.log('   ✓ Exported neat result:', exportedNeatPath);
  
  // Test lumpy result
  console.log('\n=== LUMPY RESULT TEST ===\n');
  
  // Play again
  await page.evaluate(() => {
    const btn = document.getElementById('play-again-btn');
    if (btn) btn.click();
  });
  await page.waitForTimeout(1000);
  
  // Collapse shaft again
  console.log('1. Collapse shaft');
  await page.mouse.move(cx, cy - 100);
  await page.mouse.down();
  await page.mouse.move(cx, cy, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  // Fold panels in random order (lumpy)
  console.log('\n2. Fold panels (lumpy - random order)');
  const lumpyOrder = [0, 4, 2, 6, 1, 5, 3, 7]; // Non-sequential
  for (const i of lumpyOrder) {
    const startAngle = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const endAngle = ((i + 1) / 8) * Math.PI * 2 - Math.PI / 2;
    const midAngle = (startAngle + endAngle) / 2;
    const clickRadius = gameRadius * 0.65;
    const x = cx + Math.cos(midAngle) * clickRadius;
    const y = cy + Math.sin(midAngle) * clickRadius;
    
    await page.mouse.click(x, y);
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(500);
  
  // Wrap strap
  console.log('\n3. Wrap strap');
  await page.mouse.move(cx + 50, cy);
  await page.mouse.down();
  for (let angle = 0; angle < Math.PI * 4; angle += 0.1) {
    const x = cx + Math.cos(angle) * 50;
    const y = cy + Math.sin(angle) * 50;
    await page.mouse.move(x, y);
  }
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  // Slide into sleeve
  console.log('\n4. Slide into sleeve');
  await page.mouse.move(cx, cy + 150);
  await page.mouse.down();
  await page.mouse.move(cx, cy - 100, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(1000);
  
  // Result card
  console.log('\n5. Result card (lumpy)');
  await page.screenshot({ path: resolve(artifactsDir, '06-result-lumpy-full.png'), fullPage: true });
  
  // Extract lumpy result
  const resultLumpyData = await page.evaluate(() => {
    const canvas = document.getElementById('result-canvas') as HTMLCanvasElement;
    return canvas.toDataURL('image/png');
  });
  
  const base64LumpyData = resultLumpyData.replace(/^data:image\/png;base64,/, '');
  const exportedLumpyPath = resolve(artifactsDir, 'exported-result-lumpy.png');
  writeFileSync(exportedLumpyPath, Buffer.from(base64LumpyData, 'base64'));
  
  if (!checkImageNotBlank(exportedLumpyPath)) {
    throw new Error('Exported lumpy result PNG is blank or too small!');
  }
  console.log('   ✓ Exported lumpy result:', exportedLumpyPath);
  
  console.log('\n=== ALL TESTS PASSED ===\n');
  
  await browser.close();
})();
