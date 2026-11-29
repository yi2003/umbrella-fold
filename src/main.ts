import './style.css';

type GameStep = 'collapse' | 'fold' | 'wrap' | 'slide' | 'result';

interface GameState {
  step: GameStep;
  shaftCollapsed: boolean;
  foldedPanels: boolean[];
  foldOrder: number[];
  strapWrapped: boolean;
  sleeved: boolean;
  bulgeCount: number;
}

class UmbrellaGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private resultCanvas: HTMLCanvasElement;
  private resultCtx: CanvasRenderingContext2D;
  private hint: HTMLElement;
  private state: GameState;
  private panelCount = 8;
  private isDragging = false;
  private dragStartY = 0;
  private shaftY = 0;
  private currentPanel = 0;
  private strapAngle = 0;

  constructor() {
    this.canvas = document.getElementById('canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.resultCanvas = document.getElementById('result-canvas') as HTMLCanvasElement;
    this.resultCtx = this.resultCanvas.getContext('2d')!;
    this.hint = document.getElementById('hint')!;
    
    this.state = this.initState();
    this.setupCanvas();
    this.setupEventListeners();
    this.updateHint();
    this.render();
  }

  private initState(): GameState {
    return {
      step: 'collapse',
      shaftCollapsed: false,
      foldedPanels: Array(this.panelCount).fill(false),
      foldOrder: [],
      strapWrapped: false,
      sleeved: false,
      bulgeCount: 0,
    };
  }

  private setupCanvas() {
    const resize = () => {
      const container = this.canvas.parentElement!;
      const dpr = window.devicePixelRatio || 1;
      this.canvas.width = container.clientWidth * dpr;
      this.canvas.height = container.clientHeight * dpr;
      this.canvas.style.width = container.clientWidth + 'px';
      this.canvas.style.height = container.clientHeight + 'px';
      this.ctx.scale(dpr, dpr);
      this.render();
    };
    resize();
    window.addEventListener('resize', resize);
  }

  private setupEventListeners() {
    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.canvas.addEventListener('pointercancel', (e) => this.onPointerUp(e));

    document.getElementById('play-again-btn')?.addEventListener('click', () => this.reset());
    document.getElementById('save-btn')?.addEventListener('click', () => this.saveImage());
    document.getElementById('share-btn')?.addEventListener('click', () => this.shareImage());
  }

  private onPointerDown(e: PointerEvent) {
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (this.state.step === 'collapse') {
      this.isDragging = true;
      this.dragStartY = y;
    } else if (this.state.step === 'fold') {
      this.handlePanelClick(x, y);
    } else if (this.state.step === 'wrap') {
      this.isDragging = true;
    } else if (this.state.step === 'slide') {
      this.isDragging = true;
      this.dragStartY = y;
    }
  }

  private onPointerMove(e: PointerEvent) {
    if (!this.isDragging) return;
    e.preventDefault();
    
    const rect = this.canvas.getBoundingClientRect();
    const y = e.clientY - rect.top;

    if (this.state.step === 'collapse') {
      const delta = y - this.dragStartY;
      if (delta > 50) {
        this.shaftY = Math.min(80, delta);
      }
    } else if (this.state.step === 'wrap') {
      this.strapAngle += 5;
    }
    
    this.render();
  }

  private onPointerUp(e: PointerEvent) {
    if (!this.isDragging) return;
    e.preventDefault();
    this.isDragging = false;

    if (this.state.step === 'collapse' && this.shaftY > 60) {
      this.state.shaftCollapsed = true;
      this.nextStep();
    } else if (this.state.step === 'wrap' && this.strapAngle > 300) {
      this.state.strapWrapped = true;
      this.nextStep();
    } else if (this.state.step === 'slide') {
      const rect = this.canvas.getBoundingClientRect();
      const y = e.clientY - rect.top;
      if (this.dragStartY - y > 100) {
        this.state.sleeved = true;
        this.calculateBulges();
        this.nextStep();
      }
    }
  }

  private handlePanelClick(x: number, y: number) {
    const w = this.canvas.width / window.devicePixelRatio;
    const h = this.canvas.height / window.devicePixelRatio;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.25;

    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    // Only register clicks within the umbrella circle
    if (dist > radius) return;
    
    const angle = Math.atan2(dy, dx);
    const panelIndex = Math.floor(((angle + Math.PI) / (2 * Math.PI)) * this.panelCount);
    
    if (panelIndex >= 0 && panelIndex < this.panelCount && !this.state.foldedPanels[panelIndex]) {
      this.state.foldedPanels[panelIndex] = true;
      this.state.foldOrder.push(panelIndex);
      this.currentPanel++;
      
      if (this.currentPanel >= this.panelCount) {
        this.nextStep();
      } else {
        this.render();
      }
    }
  }

  private calculateBulges() {
    let bulges = 0;
    
    // Check fold order - penalize out-of-order folds
    for (let i = 1; i < this.state.foldOrder.length; i++) {
      const diff = Math.abs(this.state.foldOrder[i] - this.state.foldOrder[i - 1]);
      if (diff > 2 && diff < this.panelCount - 2) {
        bulges++;
      }
    }
    
    this.state.bulgeCount = bulges;
  }

  private nextStep() {
    const steps: GameStep[] = ['collapse', 'fold', 'wrap', 'slide', 'result'];
    const currentIndex = steps.indexOf(this.state.step);
    if (currentIndex < steps.length - 1) {
      this.state.step = steps[currentIndex + 1];
      this.updateHint();
      this.render();
      
      if (this.state.step === 'result') {
        this.showResult();
      }
    }
  }

  private updateHint() {
    const hints: Record<GameStep, string> = {
      collapse: '向下拖动伞杆收起 | Drag the shaft down to collapse',
      fold: `折叠面料（${this.currentPanel}/${this.panelCount}）| Fold the panels (${this.currentPanel}/${this.panelCount})`,
      wrap: '画圈缠绕固定带 | Swipe to wrap the strap',
      slide: '向上拖入伞套 | Drag up to slide into sleeve',
      result: '',
    };
    this.hint.textContent = hints[this.state.step] || '';
  }

  private render() {
    const w = this.canvas.width / window.devicePixelRatio;
    const h = this.canvas.height / window.devicePixelRatio;
    
    this.ctx.clearRect(0, 0, w, h);
    
    if (this.state.step === 'collapse') {
      this.drawCollapse(w, h);
    } else if (this.state.step === 'fold') {
      this.drawFold(w, h);
    } else if (this.state.step === 'wrap') {
      this.drawWrap(w, h);
    } else if (this.state.step === 'slide') {
      this.drawSlide(w, h);
    }
  }

  private drawCollapse(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2 - 50;
    
    // Handle
    this.ctx.fillStyle = '#94a3b8';
    this.ctx.beginPath();
    this.ctx.arc(cx, cy - 30 + this.shaftY, 20, 0, Math.PI * 2);
    this.ctx.fill();
    
    // Shaft (telescoping sections)
    this.ctx.strokeStyle = '#64748b';
    this.ctx.lineWidth = 8;
    this.ctx.lineCap = 'round';
    
    const sections = 3;
    for (let i = 0; i < sections; i++) {
      const offset = i * 15;
      this.ctx.beginPath();
      this.ctx.moveTo(cx, cy - 20 + offset + this.shaftY);
      this.ctx.lineTo(cx, cy + 60 + offset + this.shaftY);
      this.ctx.stroke();
    }
    
    // Folded canopy at top
    this.ctx.fillStyle = '#3b82f6';
    for (let i = 0; i < this.panelCount; i++) {
      const angle = (i / this.panelCount) * Math.PI * 2;
      const x = cx + Math.cos(angle) * 15;
      const y = cy - 40 + this.shaftY + Math.sin(angle) * 15;
      this.ctx.beginPath();
      this.ctx.arc(x, y, 8, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  private drawFold(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.25;
    
    // Draw panels
    for (let i = 0; i < this.panelCount; i++) {
      const angle = (i / this.panelCount) * Math.PI * 2 - Math.PI / 2;
      const nextAngle = ((i + 1) / this.panelCount) * Math.PI * 2 - Math.PI / 2;
      
      this.ctx.fillStyle = this.state.foldedPanels[i] ? '#94a3b8' : '#3b82f6';
      this.ctx.beginPath();
      this.ctx.moveTo(cx, cy);
      this.ctx.arc(cx, cy, radius, angle, nextAngle);
      this.ctx.closePath();
      this.ctx.fill();
      
      this.ctx.strokeStyle = '#1e293b';
      this.ctx.lineWidth = 2;
      this.ctx.stroke();
      
      // Show fold order number
      if (this.state.foldedPanels[i]) {
        const orderIdx = this.state.foldOrder.indexOf(i);
        const textAngle = (angle + nextAngle) / 2;
        const textX = cx + Math.cos(textAngle) * radius * 0.6;
        const textY = cy + Math.sin(textAngle) * radius * 0.6;
        
        this.ctx.fillStyle = '#fff';
        this.ctx.font = 'bold 20px sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText((orderIdx + 1).toString(), textX, textY);
      }
    }
    
    // Center shaft
    this.ctx.fillStyle = '#64748b';
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private drawWrap(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2;
    
    // Folded bundle
    this.ctx.fillStyle = '#94a3b8';
    this.ctx.fillRect(cx - 30, cy - 100, 60, 200);
    
    // Strap
    this.ctx.strokeStyle = '#1e293b';
    this.ctx.lineWidth = 6;
    const wraps = Math.floor(this.strapAngle / 360);
    for (let i = 0; i < wraps + 1; i++) {
      const startAngle = i * Math.PI * 2;
      const endAngle = Math.min((i + 1) * Math.PI * 2, (this.strapAngle * Math.PI) / 180);
      this.ctx.beginPath();
      this.ctx.arc(cx, cy, 40, startAngle, endAngle);
      this.ctx.stroke();
    }
    
    if (this.strapAngle > 300) {
      // Snap closed indicator
      this.ctx.fillStyle = '#10b981';
      this.ctx.beginPath();
      this.ctx.arc(cx + 40, cy, 8, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  private drawSlide(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2;
    
    // Sleeve
    this.ctx.fillStyle = '#e2e8f0';
    this.ctx.strokeStyle = '#64748b';
    this.ctx.lineWidth = 3;
    this.ctx.fillRect(cx - 40, cy - 50, 80, 300);
    this.ctx.strokeRect(cx - 40, cy - 50, 80, 300);
    
    // Bundle
    const bulgeOffset = this.state.bulgeCount * 5;
    this.ctx.fillStyle = '#94a3b8';
    this.ctx.fillRect(cx - 30 - bulgeOffset, cy + 150, 60 + bulgeOffset * 2, 150);
    
    // Arrow hint
    this.ctx.strokeStyle = '#3b82f6';
    this.ctx.lineWidth = 4;
    this.ctx.beginPath();
    this.ctx.moveTo(cx, cy + 220);
    this.ctx.lineTo(cx, cy + 180);
    this.ctx.stroke();
    this.ctx.beginPath();
    this.ctx.moveTo(cx, cy + 180);
    this.ctx.lineTo(cx - 10, cy + 190);
    this.ctx.moveTo(cx, cy + 180);
    this.ctx.lineTo(cx + 10, cy + 190);
    this.ctx.stroke();
  }

  private showResult() {
    // Draw result card on result canvas
    const exportWidth = 1080;
    const exportHeight = 1920;
    this.resultCanvas.width = exportWidth;
    this.resultCanvas.height = exportHeight;
    
    const ctx = this.resultCtx;
    
    // Background gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, exportHeight);
    gradient.addColorStop(0, '#3b82f6');
    gradient.addColorStop(1, '#1e40af');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, exportWidth, exportHeight);
    
    // Title
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 80px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('折伞', exportWidth / 2, 200);
    ctx.font = '40px sans-serif';
    ctx.fillText('Fold the Umbrella', exportWidth / 2, 280);
    
    // Draw sleeved umbrella
    const cx = exportWidth / 2;
    const cy = exportHeight / 2;
    const isNeat = this.state.bulgeCount <= 1;
    
    // Sleeve
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    const sleeveWidth = isNeat ? 180 : 220;
    ctx.fillRect(cx - sleeveWidth / 2, cy - 200, sleeveWidth, 500);
    ctx.strokeRect(cx - sleeveWidth / 2, cy - 200, sleeveWidth, 500);
    
    // Bulges if not neat
    if (!isNeat) {
      ctx.fillStyle = '#94a3b8';
      for (let i = 0; i < this.state.bulgeCount; i++) {
        const bulgeY = cy - 100 + i * 100;
        const side = i % 2 === 0 ? 1 : -1;
        ctx.beginPath();
        ctx.ellipse(cx + side * sleeveWidth / 2, bulgeY, 30, 50, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    
    // Score
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 60px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`整洁度 Neatness: ${Math.max(0, 100 - this.state.bulgeCount * 20)}%`, cx, cy + 450);
    
    // Verdict
    const verdicts = isNeat
      ? ['完美！Perfect!', '专家级！Expert!', '太棒了！Awesome!']
      : ['有点鼓包... A bit lumpy...', '下次加油！Try again!', '需要练习！Practice makes perfect!'];
    const verdict = verdicts[Math.floor(Math.random() * verdicts.length)];
    ctx.font = '48px sans-serif';
    ctx.fillText(verdict, cx, cy + 550);
    
    // Show result card
    const resultCard = document.getElementById('result-card')!;
    resultCard.classList.remove('hidden');
    
    // Show share button if Web Share API is available
    if ('share' in navigator) {
      document.getElementById('share-btn')?.classList.remove('hidden');
    }
  }

  private async saveImage() {
    const link = document.createElement('a');
    link.download = `umbrella-fold-${Date.now()}.png`;
    link.href = this.resultCanvas.toDataURL('image/png');
    link.click();
  }

  private async shareImage() {
    try {
      const blob = await new Promise<Blob>((resolve) => {
        this.resultCanvas.toBlob((blob) => resolve(blob!), 'image/png');
      });
      
      const file = new File([blob], 'umbrella-fold.png', { type: 'image/png' });
      
      if (navigator.share && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: '折伞 Fold the Umbrella',
          text: '我的折伞成绩 | My umbrella folding result',
        });
      }
    } catch (err) {
      console.error('Share failed:', err);
    }
  }

  private reset() {
    this.state = this.initState();
    this.shaftY = 0;
    this.currentPanel = 0;
    this.strapAngle = 0;
    document.getElementById('result-card')?.classList.add('hidden');
    this.updateHint();
    this.render();
  }
}

// Start game
new UmbrellaGame();
