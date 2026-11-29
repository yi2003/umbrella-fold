import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'fs';
import { resolve } from 'path';

const artifactsDir = '/opt/cursor/artifacts';
mkdirSync(artifactsDir, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  
  const page = await context.newPage();
  
  // Start dev server or use built dist
  await page.goto('http://localhost:4173'); // Will use preview server
  
  console.log('Step 1: Collapse shaft');
  await page.screenshot({ path: resolve(artifactsDir, '01-step-collapse.png') });
  
  // Drag down shaft
  await page.mouse.move(195, 300);
  await page.mouse.down();
  await page.mouse.move(195, 400, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  console.log('Step 2: Fold panels');
  await page.screenshot({ path: resolve(artifactsDir, '02-step-fold.png') });
  
  // Click panels (neat order: sequential)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const radius = 100;
    const x = 195 + Math.cos(angle) * radius;
    const y = 422 + Math.sin(angle) * radius;
    await page.mouse.click(x, y);
    await page.waitForTimeout(200);
  }
  
  console.log('Step 3: Wrap strap');
  await page.screenshot({ path: resolve(artifactsDir, '03-step-wrap.png') });
  
  // Circle gesture
  const cx = 195, cy = 422;
  await page.mouse.move(cx + 50, cy);
  await page.mouse.down();
  for (let angle = 0; angle < Math.PI * 2.5; angle += 0.2) {
    const x = cx + Math.cos(angle) * 50;
    const y = cy + Math.sin(angle) * 50;
    await page.mouse.move(x, y);
  }
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  console.log('Step 4: Slide into sleeve');
  await page.screenshot({ path: resolve(artifactsDir, '04-step-slide.png') });
  
  // Drag up
  await page.mouse.move(195, 600);
  await page.mouse.down();
  await page.mouse.move(195, 400, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  console.log('Result card (neat)');
  await page.screenshot({ path: resolve(artifactsDir, '05-result-neat.png'), fullPage: true });
  
  // We'll manually extract the canvas result image using evaluate
  const resultImageData = await page.evaluate(() => {
    const canvas = document.getElementById('result-canvas') as HTMLCanvasElement;
    return canvas.toDataURL('image/png');
  });
  
  // Save the extracted image
  const base64Data = resultImageData.replace(/^data:image\/png;base64,/, '');
  const exportedImagePath = resolve(artifactsDir, 'exported-result-neat.png');
  writeFileSync(exportedImagePath, Buffer.from(base64Data, 'base64'));
  console.log('Saved exported image:', exportedImagePath);
  
  // Play again for lumpy result - use JavaScript click
  await page.evaluate(() => {
    const btn = document.getElementById('play-again-btn');
    if (btn) btn.click();
  });
  await page.waitForTimeout(1000);
  
  console.log('Testing lumpy result...');
  
  // Collapse shaft
  await page.mouse.move(195, 300);
  await page.mouse.down();
  await page.mouse.move(195, 400, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  // Click panels in random order (lumpy)
  const panelOrder = [0, 4, 2, 6, 1, 5, 3, 7]; // Non-sequential order
  for (const i of panelOrder) {
    const angle = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const radius = 100;
    const x = 195 + Math.cos(angle) * radius;
    const y = 422 + Math.sin(angle) * radius;
    await page.mouse.click(x, y);
    await page.waitForTimeout(200);
  }
  
  // Wrap strap
  await page.mouse.move(cx + 50, cy);
  await page.mouse.down();
  for (let angle = 0; angle < Math.PI * 2.5; angle += 0.2) {
    const x = cx + Math.cos(angle) * 50;
    const y = cy + Math.sin(angle) * 50;
    await page.mouse.move(x, y);
  }
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  // Slide into sleeve
  await page.mouse.move(195, 600);
  await page.mouse.down();
  await page.mouse.move(195, 400, { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  
  console.log('Result card (lumpy)');
  await page.screenshot({ path: resolve(artifactsDir, '06-result-lumpy.png') });
  
  console.log('All tests completed!');
  
  await browser.close();
})();
