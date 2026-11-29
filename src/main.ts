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
    const outerRadius = Math.min(w, h) * 0.3;

    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    
    // Accept clicks within the outer radius
    if (dist > outerRadius) return;
    
    const angle = Math.atan2(dy, dx);
    const panelIndex = Math.floor(((angle + Math.PI) / (2 * Math.PI)) * this.panelCount);
    
    if (panelIndex >= 0 && panelIndex < this.panelCount && !this.state.foldedPanels[panelIndex]) {
      this.state.foldedPanels[panelIndex] = true;
      this.state.foldOrder.push(panelIndex);
      this.currentPanel++;
      this.updateHint();
      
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
    const cy = h / 2;
    
    // Extended shaft sections (before collapse)
    const shaftBaseY = cy + 150;
    const collapseProgress = Math.min(1, this.shaftY / 80);
    
    // Draw telescoping shaft sections
    this.ctx.strokeStyle = '#64748b';
    this.ctx.lineWidth = 10;
    this.ctx.lineCap = 'round';
    
    // Section 3 (bottom, thickest)
    this.ctx.lineWidth = 14;
    this.ctx.beginPath();
    this.ctx.moveTo(cx, shaftBaseY - collapseProgress * 60);
    this.ctx.lineTo(cx, shaftBaseY);
    this.ctx.stroke();
    
    // Section 2 (middle)
    this.ctx.lineWidth = 11;
    this.ctx.beginPath();
    this.ctx.moveTo(cx, shaftBaseY - 80 - collapseProgress * 50);
    this.ctx.lineTo(cx, shaftBaseY - collapseProgress * 60);
    this.ctx.stroke();
    
    // Section 1 (top, thinnest)
    this.ctx.lineWidth = 8;
    this.ctx.beginPath();
    this.ctx.moveTo(cx, cy - 50);
    this.ctx.lineTo(cx, shaftBaseY - 80 - collapseProgress * 50);
    this.ctx.stroke();
    
    // Handle at bottom
    this.ctx.fillStyle = '#94a3b8';
    this.ctx.beginPath();
    this.ctx.arc(cx, shaftBaseY + 10, 12, 0, Math.PI);
    this.ctx.fill();
    this.ctx.fillRect(cx - 12, shaftBaseY, 24, 10);
    
    // Folded canopy at top (ribs visible)
    const canopyY = cy - 60;
    for (let i = 0; i < this.panelCount; i++) {
      const angle = (i / this.panelCount) * Math.PI * 2;
      const ribLength = 30;
      const x2 = cx + Math.cos(angle) * ribLength;
      const y2 = canopyY + Math.sin(angle) * ribLength;
      
      // Rib
      this.ctx.strokeStyle = '#64748b';
      this.ctx.lineWidth = 3;
      this.ctx.beginPath();
      this.ctx.moveTo(cx, canopyY);
      this.ctx.lineTo(x2, y2);
      this.ctx.stroke();
      
      // Fabric between ribs
      const nextAngle = ((i + 1) / this.panelCount) * Math.PI * 2;
      const x3 = cx + Math.cos(nextAngle) * ribLength;
      const y3 = canopyY + Math.sin(nextAngle) * ribLength;
      
      this.ctx.fillStyle = i % 2 === 0 ? '#3b82f6' : '#2563eb';
      this.ctx.beginPath();
      this.ctx.moveTo(cx, canopyY);
      this.ctx.lineTo(x2, y2);
      this.ctx.lineTo(x3, y3);
      this.ctx.closePath();
      this.ctx.fill();
    }
    
    // Central ferrule
    this.ctx.fillStyle = '#64748b';
    this.ctx.beginPath();
    this.ctx.arc(cx, canopyY, 6, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private drawFold(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2;
    const outerRadius = Math.min(w, h) * 0.3;
    const innerRadius = 25;
    
    // Draw instruction text
    this.ctx.fillStyle = '#64748b';
    this.ctx.font = '14px sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('点击每片面料折叠 Tap each panel to fold', cx, cy - outerRadius - 30);
    
    // Draw panels (top-down view of umbrella)
    for (let i = 0; i < this.panelCount; i++) {
      const angle = (i / this.panelCount) * Math.PI * 2 - Math.PI / 2;
      const nextAngle = ((i + 1) / this.panelCount) * Math.PI * 2 - Math.PI / 2;
      const midAngle = (angle + nextAngle) / 2;
      
      const isFolded = this.state.foldedPanels[i];
      const foldRadius = isFolded ? innerRadius * 1.5 : outerRadius;
      
      // Fabric panel
      this.ctx.fillStyle = isFolded ? '#94a3b8' : (i % 2 === 0 ? '#3b82f6' : '#2563eb');
      this.ctx.beginPath();
      this.ctx.moveTo(cx, cy);
      this.ctx.arc(cx, cy, foldRadius, angle, nextAngle);
      this.ctx.closePath();
      this.ctx.fill();
      
      // Panel border
      this.ctx.strokeStyle = '#1e293b';
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.moveTo(cx, cy);
      this.ctx.lineTo(
        cx + Math.cos(angle) * foldRadius,
        cy + Math.sin(angle) * foldRadius
      );
      this.ctx.stroke();
      
      // Rib (wire frame)
      this.ctx.strokeStyle = '#64748b';
      this.ctx.lineWidth = 3;
      this.ctx.beginPath();
      this.ctx.moveTo(cx, cy);
      this.ctx.lineTo(
        cx + Math.cos(midAngle) * outerRadius,
        cy + Math.sin(midAngle) * outerRadius
      );
      this.ctx.stroke();
      
      // Show fold order number on folded panels
      if (isFolded) {
        const orderIdx = this.state.foldOrder.indexOf(i);
        const textX = cx + Math.cos(midAngle) * innerRadius * 1.2;
        const textY = cy + Math.sin(midAngle) * innerRadius * 1.2;
        
        this.ctx.fillStyle = '#fff';
        this.ctx.font = 'bold 16px sans-serif';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText((orderIdx + 1).toString(), textX, textY);
      } else {
        // Show tap indicator on unfolded panels
        const textX = cx + Math.cos(midAngle) * outerRadius * 0.65;
        const textY = cy + Math.sin(midAngle) * outerRadius * 0.65;
        
        this.ctx.strokeStyle = '#fff';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.arc(textX, textY, 20, 0, Math.PI * 2);
        this.ctx.stroke();
      }
    }
    
    // Center ferrule
    this.ctx.fillStyle = '#64748b';
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, innerRadius, 0, Math.PI * 2);
    this.ctx.fill();
    
    // Central cap highlight
    this.ctx.fillStyle = '#475569';
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, innerRadius * 0.5, 0, Math.PI * 2);
    this.ctx.fill();
  }

  private drawWrap(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2;
    
    // Instruction
    this.ctx.fillStyle = '#64748b';
    this.ctx.font = '14px sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('画圈缠绕固定 Draw circles to wrap', cx, cy - 150);
    
    // Folded umbrella bundle (side view)
    const bundleWidth = 35;
    const bundleHeight = 180;
    
    // Bundle shadow
    this.ctx.fillStyle = 'rgba(0,0,0,0.1)';
    this.ctx.fillRect(cx - bundleWidth + 4, cy - bundleHeight/2 + 4, bundleWidth * 2, bundleHeight);
    
    // Bundle body
    const gradient = this.ctx.createLinearGradient(cx - bundleWidth, cy, cx + bundleWidth, cy);
    gradient.addColorStop(0, '#8694a8');
    gradient.addColorStop(0.5, '#94a3b8');
    gradient.addColorStop(1, '#8694a8');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(cx - bundleWidth, cy - bundleHeight/2, bundleWidth * 2, bundleHeight);
    
    // Fabric texture lines
    this.ctx.strokeStyle = 'rgba(0,0,0,0.1)';
    this.ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const y = cy - bundleHeight/2 + (i * bundleHeight / 7);
      this.ctx.beginPath();
      this.ctx.moveTo(cx - bundleWidth, y);
      this.ctx.lineTo(cx + bundleWidth, y);
      this.ctx.stroke();
    }
    
    // Strap wrapping around
    const wraps = Math.floor(this.strapAngle / 360);
    const wrapRadius = bundleWidth + 8;
    
    this.ctx.strokeStyle = '#1e293b';
    this.ctx.lineWidth = 8;
    this.ctx.lineCap = 'round';
    
    for (let i = 0; i < wraps + 1; i++) {
      const startAngle = i * Math.PI * 2;
      const endAngle = Math.min((i + 1) * Math.PI * 2, (this.strapAngle * Math.PI) / 180);
      const wrapY = cy - bundleHeight/2 + 40 + i * 25;
      
      this.ctx.beginPath();
      this.ctx.arc(cx, wrapY, wrapRadius, startAngle, endAngle);
      this.ctx.stroke();
    }
    
    // Snap closure when complete
    if (this.strapAngle > 300) {
      this.ctx.fillStyle = '#10b981';
      this.ctx.beginPath();
      this.ctx.arc(cx + wrapRadius, cy, 12, 0, Math.PI * 2);
      this.ctx.fill();
      
      this.ctx.fillStyle = '#fff';
      this.ctx.font = 'bold 16px sans-serif';
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.fillText('✓', cx + wrapRadius, cy);
    }
  }

  private drawSlide(w: number, h: number) {
    const cx = w / 2;
    const cy = h / 2;
    
    // Instruction
    this.ctx.fillStyle = '#64748b';
    this.ctx.font = '14px sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('向上滑入伞套 Slide up into sleeve', cx, cy - 180);
    
    // Sleeve (storage pouch)
    const sleeveWidth = 70;
    const sleeveHeight = 220;
    
    // Sleeve shadow
    this.ctx.fillStyle = 'rgba(0,0,0,0.1)';
    this.ctx.fillRect(cx - sleeveWidth/2 + 3, cy - 100 + 3, sleeveWidth, sleeveHeight);
    
    // Sleeve body
    this.ctx.fillStyle = '#e2e8f0';
    this.ctx.strokeStyle = '#94a3b8';
    this.ctx.lineWidth = 3;
    this.ctx.fillRect(cx - sleeveWidth/2, cy - 100, sleeveWidth, sleeveHeight);
    this.ctx.strokeRect(cx - sleeveWidth/2, cy - 100, sleeveWidth, sleeveHeight);
    
    // Sleeve opening at top
    this.ctx.fillStyle = '#cbd5e1';
    this.ctx.fillRect(cx - sleeveWidth/2, cy - 100, sleeveWidth, 15);
    
    // Bundle below sleeve
    const bundleWidth = 35;
    const bundleHeight = 160;
    
    // Bundle with wrapped strap
    const gradient = this.ctx.createLinearGradient(cx - bundleWidth, cy, cx + bundleWidth, cy);
    gradient.addColorStop(0, '#8694a8');
    gradient.addColorStop(0.5, '#94a3b8');
    gradient.addColorStop(1, '#8694a8');
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(cx - bundleWidth, cy + 130, bundleWidth * 2, bundleHeight);
    
    // Wrapped strap lines
    this.ctx.strokeStyle = '#1e293b';
    this.ctx.lineWidth = 6;
    for (let i = 0; i < 3; i++) {
      const y = cy + 150 + i * 40;
      this.ctx.beginPath();
      this.ctx.moveTo(cx - bundleWidth, y);
      this.ctx.lineTo(cx + bundleWidth, y);
      this.ctx.stroke();
    }
    
    // Upward arrow hint
    this.ctx.strokeStyle = '#3b82f6';
    this.ctx.lineWidth = 5;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    
    // Arrow shaft
    this.ctx.beginPath();
    this.ctx.moveTo(cx, cy + 100);
    this.ctx.lineTo(cx, cy + 30);
    this.ctx.stroke();
    
    // Arrow head
    this.ctx.beginPath();
    this.ctx.moveTo(cx, cy + 30);
    this.ctx.lineTo(cx - 12, cy + 45);
    this.ctx.moveTo(cx, cy + 30);
    this.ctx.lineTo(cx + 12, cy + 45);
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
    ctx.font = 'bold 100px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('折伞', exportWidth / 2, 200);
    ctx.font = '50px sans-serif';
    ctx.fillText('Fold the Umbrella', exportWidth / 2, 300);
    
    // Draw sleeved umbrella (much larger and more detailed)
    const cx = exportWidth / 2;
    const cy = exportHeight / 2 + 100;
    const isNeat = this.state.bulgeCount <= 1;
    
    const sleeveWidth = isNeat ? 220 : 280;
    const sleeveHeight = 700;
    
    // Sleeve shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(cx - sleeveWidth / 2 + 10, cy - sleeveHeight / 2 + 10, sleeveWidth, sleeveHeight);
    
    // Sleeve body
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 10;
    ctx.fillRect(cx - sleeveWidth / 2, cy - sleeveHeight / 2, sleeveWidth, sleeveHeight);
    ctx.strokeRect(cx - sleeveWidth / 2, cy - sleeveHeight / 2, sleeveWidth, sleeveHeight);
    
    // Sleeve opening at top
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - sleeveWidth / 2, cy - sleeveHeight / 2, sleeveWidth, 30);
    
    // Sleeve label area
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(cx - sleeveWidth / 2 + 20, cy + sleeveHeight / 2 - 120, sleeveWidth - 40, 80);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(cx - sleeveWidth / 2 + 20, cy + sleeveHeight / 2 - 120, sleeveWidth - 40, 80);
    
    // Visible umbrella inside sleeve (neat or lumpy)
    if (isNeat) {
      // Neat: smooth cylinder visible through semi-transparent sleeve
      const bundleGradient = ctx.createLinearGradient(cx - 80, cy, cx + 80, cy);
      bundleGradient.addColorStop(0, '#8694a8');
      bundleGradient.addColorStop(0.5, '#94a3b8');
      bundleGradient.addColorStop(1, '#8694a8');
      ctx.fillStyle = bundleGradient;
      ctx.fillRect(cx - 80, cy - sleeveHeight / 2 + 50, 160, sleeveHeight - 100);
      
      // Strap wraps (neat and even)
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 12;
      for (let i = 0; i < 4; i++) {
        const y = cy - sleeveHeight / 2 + 150 + i * 120;
        ctx.beginPath();
        ctx.moveTo(cx - 80, y);
        ctx.lineTo(cx + 80, y);
        ctx.stroke();
      }
    } else {
      // Lumpy: visible bulges
      ctx.fillStyle = '#94a3b8';
      const bulgePositions = [
        { y: cy - 200, width: 100 },
        { y: cy - 50, width: 120 },
        { y: cy + 100, width: 110 },
      ];
      
      for (let i = 0; i < Math.min(this.state.bulgeCount, 3); i++) {
        const pos = bulgePositions[i];
        const side = i % 2 === 0 ? 1 : -1;
        
        // Bulge protruding from sleeve
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.ellipse(
          cx + side * sleeveWidth / 2,
          pos.y,
          side === 1 ? 50 : -50,
          80,
          0,
          side === 1 ? -Math.PI / 2 : Math.PI / 2,
          side === 1 ? Math.PI / 2 : Math.PI * 1.5
        );
        ctx.fill();
        
        // Outline
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      
      // Visible irregular bundle through sleeve
      ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
      for (let i = 0; i < sleeveHeight - 100; i += 20) {
        const y = cy - sleeveHeight / 2 + 50 + i;
        const bulge = Math.sin(i * 0.15) * 20;
        ctx.fillRect(cx - 80 + bulge, y, 160 - Math.abs(bulge), 15);
      }
    }
    
    // Score badge
    const badgeY = cy + sleeveHeight / 2 + 150;
    const score = Math.max(0, 100 - this.state.bulgeCount * 20);
    
    // Badge background (rounded rectangle)
    ctx.fillStyle = isNeat ? '#10b981' : '#f59e0b';
    const badgeX = cx - 180;
    const badgeW = 360;
    const badgeH = 100;
    const radius = 20;
    ctx.beginPath();
    ctx.moveTo(badgeX + radius, badgeY - 70);
    ctx.lineTo(badgeX + badgeW - radius, badgeY - 70);
    ctx.arcTo(badgeX + badgeW, badgeY - 70, badgeX + badgeW, badgeY - 70 + radius, radius);
    ctx.lineTo(badgeX + badgeW, badgeY - 70 + badgeH - radius);
    ctx.arcTo(badgeX + badgeW, badgeY - 70 + badgeH, badgeX + badgeW - radius, badgeY - 70 + badgeH, radius);
    ctx.lineTo(badgeX + radius, badgeY - 70 + badgeH);
    ctx.arcTo(badgeX, badgeY - 70 + badgeH, badgeX, badgeY - 70 + badgeH - radius, radius);
    ctx.lineTo(badgeX, badgeY - 70 + radius);
    ctx.arcTo(badgeX, badgeY - 70, badgeX + radius, badgeY - 70, radius);
    ctx.closePath();
    ctx.fill();
    
    // Score text
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 70px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${score}%`, cx, badgeY - 20);
    
    // Verdict below badge
    const verdicts = isNeat
      ? ['完美！Perfect!', '专家级！Expert!', '太棒了！Awesome!']
      : ['有点鼓包... A bit lumpy...', '下次加油！Try again!', '需要练习！Practice makes perfect!'];
    const verdict = verdicts[Math.floor(Math.random() * verdicts.length)];
    ctx.fillStyle = '#fff';
    ctx.font = '50px sans-serif';
    ctx.fillText(verdict, cx, badgeY + 100);
    
    // Footer
    ctx.font = '32px sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillText('整洁度 Neatness Score', cx, badgeY + 180);
    
    console.log('Result canvas drawn:', exportWidth, 'x', exportHeight, 'bulges:', this.state.bulgeCount);
    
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
