class InfiniteGridDrawing {
    constructor() {
        this.gridCanvas = document.getElementById('grid-canvas');
        this.drawCanvas = document.getElementById('draw-canvas');
        this.gridCtx = this.gridCanvas.getContext('2d');
        this.drawCtx = this.drawCanvas.getContext('2d');
        
        this.scale = 1;
        this.offsetX = 0;
        this.offsetY = 0;
        this.isDragging = false;
        this.dragStartX = 0;
        this.dragStartY = 0;
        this.startX = 0;
        this.startY = 0;
        
        this.gridSize = 20; // Distance between grid points
        this.dotRadius = 2;
        
        this.selectedPoint = null;
        this.lines = [];
        this.shapes = [];
        this.history = [];
        this.redoStack = [];
        
        this.currentTool = 'line'; // 'line' or 'shape'
        this.currentShapeType = 'circle'; // 'circle', 'rectangle', 'triangle'
        
        this.setupEventListeners();
        this.resizeCanvases();
        this.drawGrid();
        this.saveState();
    }
    
    setupEventListeners() {
        // Canvas event listeners
        this.drawCanvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
        this.drawCanvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
        this.drawCanvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
        this.drawCanvas.addEventListener('wheel', this.handleWheel.bind(this));
        
        // Window event listeners
        window.addEventListener('resize', this.handleResize.bind(this));
        window.addEventListener('keydown', this.handleKeyDown.bind(this));
        
        // Toolbar event listeners
        document.getElementById('line-tool').addEventListener('click', () => this.setTool('line'));
        document.getElementById('shape-tool').addEventListener('click', () => this.setTool('shape'));
        document.getElementById('circle-btn').addEventListener('click', () => this.setShapeType('circle'));
        document.getElementById('rectangle-btn').addEventListener('click', () => this.setShapeType('rectangle'));
        document.getElementById('triangle-btn').addEventListener('click', () => this.setShapeType('triangle'));
        document.getElementById('clear-btn').addEventListener('click', () => this.clearAll());
    }
    
    setTool(tool) {
        this.currentTool = tool;
        document.getElementById('line-tool').classList.toggle('active', tool === 'line');
        document.getElementById('shape-tool').classList.toggle('active', tool === 'shape');
        document.getElementById('mode-indicator').textContent = 
            tool === 'line' ? 'Line Mode' : `Shape Mode: ${this.currentShapeType}`;
        
        // Reset selection when switching tools
        this.selectedPoint = null;
        this.redraw();
    }
    
    setShapeType(shapeType) {
        this.currentShapeType = shapeType;
        document.getElementById('mode-indicator').textContent = 
            `Shape Mode: ${shapeType}`;
    }
    
    resizeCanvases() {
        const container = document.getElementById('canvas-container');
        this.gridCanvas.width = container.clientWidth;
        this.gridCanvas.height = container.clientHeight;
        this.drawCanvas.width = container.clientWidth;
        this.drawCanvas.height = container.clientHeight;
    }
    
    handleMouseDown(e) {
        const rect = this.drawCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // Convert to world coordinates
        const worldX = (x - this.offsetX) / this.scale;
        const worldY = (y - this.offsetY) / this.scale;
        
        if (e.shiftKey) {
            // Start panning
            this.isDragging = true;
            this.dragStartX = x;
            this.dragStartY = y;
        } else if (this.currentTool === 'line') {
            // Find closest grid point
            const gridPoint = this.getClosestGridPoint(worldX, worldY);
            const canvasX = gridPoint.x * this.scale + this.offsetX;
            const canvasY = gridPoint.y * this.scale + this.offsetY;
            
            // Check if clicked near a grid point
            const distance = Math.sqrt(Math.pow(x - canvasX, 2) + Math.pow(y - canvasY, 2));
            if (distance <= this.dotRadius * this.scale * 2) {
                if (this.selectedPoint && 
                    this.selectedPoint.x === gridPoint.x && 
                    this.selectedPoint.y === gridPoint.y) {
                    // Deselect if clicking the same point
                    this.selectedPoint = null;
                } else {
                    if (this.selectedPoint) {
                        // Draw line between selected point and current point
                        this.lines.push({
                            x1: this.selectedPoint.x,
                            y1: this.selectedPoint.y,
                            x2: gridPoint.x,
                            y2: gridPoint.y
                        });
                        this.saveState();
                        this.selectedPoint = null;
                    } else {
                        // Select the point
                        this.selectedPoint = { x: gridPoint.x, y: gridPoint.y };
                    }
                }
                this.redraw();
            }
        } else if (this.currentTool === 'shape') {
            // Place shape at current position (not snapped to grid)
            this.placeShape(worldX, worldY);
        }
    }
    
    handleMouseMove(e) {
        const rect = this.drawCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        if (this.isDragging) {
            // Pan the view
            this.offsetX += x - this.dragStartX;
            this.offsetY += y - this.dragStartY;
            this.dragStartX = x;
            this.dragStartY = y;
            this.redraw();
        }
    }
    
    handleMouseUp(e) {
        this.isDragging = false;
    }
    
    handleWheel(e) {
        e.preventDefault();
        
        const rect = this.drawCanvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        // Convert mouse position to world coordinates before scaling
        const worldXBefore = (mouseX - this.offsetX) / this.scale;
        const worldYBefore = (mouseY - this.offsetY) / this.scale;
        
        // Adjust scale
        const scaleFactor = e.deltaY > 0 ? 0.9 : 1.1;
        this.scale *= scaleFactor;
        
        // Limit zoom
        this.scale = Math.max(0.1, Math.min(this.scale, 5));
        
        // Convert mouse position to world coordinates after scaling
        const worldXAfter = (mouseX - this.offsetX) / this.scale;
        const worldYAfter = (mouseY - this.offsetY) / this.scale;
        
        // Adjust offset to zoom towards mouse position
        this.offsetX += (worldXAfter - worldXBefore) * this.scale;
        this.offsetY += (worldYAfter - worldYBefore) * this.scale;
        
        this.redraw();
    }
    
    handleResize() {
        this.resizeCanvases();
        this.redraw();
    }
    
    handleKeyDown(e) {
        // Undo/Redo functionality
        if (e.ctrlKey || e.metaKey) {
            if (e.key === 'z' || e.key === 'Z') {
                e.preventDefault();
                if (e.shiftKey) {
                    // Redo
                    this.redo();
                } else {
                    // Undo
                    this.undo();
                }
            }
        }
    }
    
    getClosestGridPoint(x, y) {
        // Round to nearest grid point
        const gridX = Math.round(x / this.gridSize) * this.gridSize;
        const gridY = Math.round(y / this.gridSize) * this.gridSize;
        return { x: gridX, y: gridY };
    }
    
    placeShape(x, y) {
        const shape = {
            type: this.currentShapeType,
            x: x,
            y: y,
            size: 20 // Default size
        };
        this.shapes.push(shape);
        this.saveState();
        this.redraw();
    }
    
    drawGrid() {
        this.gridCtx.clearRect(0, 0, this.gridCanvas.width, this.gridCanvas.height);
        
        // Draw grid points
        this.gridCtx.fillStyle = 'black';
        
        // Calculate visible area in world coordinates
        const startX = Math.floor((-this.offsetX) / (this.gridSize * this.scale));
        const endX = Math.ceil((this.gridCanvas.width - this.offsetX) / (this.gridSize * this.scale));
        const startY = Math.floor((-this.offsetY) / (this.gridSize * this.scale));
        const endY = Math.ceil((this.gridCanvas.height - this.offsetY) / (this.gridSize * this.scale));
        
        // Draw grid points
        for (let x = startX; x <= endX; x++) {
            for (let y = startY; y <= endY; y++) {
                const canvasX = x * this.gridSize * this.scale + this.offsetX;
                const canvasY = y * this.gridSize * this.scale + this.offsetY;
                
                this.gridCtx.beginPath();
                this.gridCtx.arc(canvasX, canvasY, this.dotRadius * this.scale, 0, Math.PI * 2);
                this.gridCtx.fill();
            }
        }
    }
    
    redraw() {
        // Clear draw canvas
        this.drawCtx.clearRect(0, 0, this.drawCanvas.width, this.drawCanvas.height);
        
        // Draw lines
        this.drawCtx.strokeStyle = 'black';
        this.drawCtx.lineWidth = 1;
        this.drawCtx.lineCap = 'round';
        
        for (const line of this.lines) {
            const x1 = line.x1 * this.scale + this.offsetX;
            const y1 = line.y1 * this.scale + this.offsetY;
            const x2 = line.x2 * this.scale + this.offsetX;
            const y2 = line.y2 * this.scale + this.offsetY;
            
            this.drawCtx.beginPath();
            this.drawCtx.moveTo(x1, y1);
            this.drawCtx.lineTo(x2, y2);
            this.drawCtx.stroke();
        }
        
        // Draw shapes
        for (const shape of this.shapes) {
            this.drawShape(shape);
        }
        
        // Draw selected point if in line mode
        if (this.selectedPoint && this.currentTool === 'line') {
            const x = this.selectedPoint.x * this.scale + this.offsetX;
            const y = this.selectedPoint.y * this.scale + this.offsetY;
            
            this.drawCtx.fillStyle = 'red';
            this.drawCtx.beginPath();
            this.drawCtx.arc(x, y, this.dotRadius * this.scale * 2, 0, Math.PI * 2);
            this.drawCtx.fill();
            
            // Draw original black dot on top
            this.drawCtx.fillStyle = 'black';
            this.drawCtx.beginPath();
            this.drawCtx.arc(x, y, this.dotRadius * this.scale, 0, Math.PI * 2);
            this.drawCtx.fill();
        }
        
        // Redraw grid
        this.drawGrid();
    }
    
    drawShape(shape) {
        this.drawCtx.fillStyle = 'black';
        
        const x = shape.x * this.scale + this.offsetX;
        const y = shape.y * this.scale + this.offsetY;
        const size = shape.size * this.scale;
        
        switch (shape.type) {
            case 'circle':
                this.drawCtx.beginPath();
                this.drawCtx.arc(x, y, size / 2, 0, Math.PI * 2);
                this.drawCtx.fill();
                break;
                
            case 'rectangle':
                this.drawCtx.fillRect(x - size / 2, y - size / 3, size, size / 1.5);
                break;
                
            case 'triangle':
                this.drawCtx.beginPath();
                this.drawCtx.moveTo(x, y - size / 2);
                this.drawCtx.lineTo(x - size / 2, y + size / 2);
                this.drawCtx.lineTo(x + size / 2, y + size / 2);
                this.drawCtx.closePath();
                this.drawCtx.fill();
                break;
        }
    }
    
    saveState() {
        // Save current state to history
        this.history.push({
            lines: JSON.parse(JSON.stringify(this.lines)),
            shapes: JSON.parse(JSON.stringify(this.shapes)),
            scale: this.scale,
            offsetX: this.offsetX,
            offsetY: this.offsetY
        });
        
        // Limit history size
        if (this.history.length > 50) {
            this.history.shift();
        }
        
        // Clear redo stack when making a new action
        this.redoStack = [];
    }
    
    undo() {
        if (this.history.length > 0) {
            // Save current state to redo stack
            this.redoStack.push({
                lines: JSON.parse(JSON.stringify(this.lines)),
                shapes: JSON.parse(JSON.stringify(this.shapes)),
                scale: this.scale,
                offsetX: this.offsetX,
                offsetY: this.offsetY
            });
            
            // Restore previous state
            const prevState = this.history.pop();
            this.lines = prevState.lines;
            this.shapes = prevState.shapes;
            this.scale = prevState.scale;
            this.offsetX = prevState.offsetX;
            this.offsetY = prevState.offsetY;
            
            this.redraw();
        }
    }
    
    redo() {
        if (this.redoStack.length > 0) {
            // Save current state to history
            this.history.push({
                lines: JSON.parse(JSON.stringify(this.lines)),
                shapes: JSON.parse(JSON.stringify(this.shapes)),
                scale: this.scale,
                offsetX: this.offsetX,
                offsetY: this.offsetY
            });
            
            // Restore redo state
            const nextState = this.redoStack.pop();
            this.lines = nextState.lines;
            this.shapes = nextState.shapes;
            this.scale = nextState.scale;
            this.offsetX = nextState.offsetX;
            this.offsetY = nextState.offsetY;
            
            this.redraw();
        }
    }
    
    clearAll() {
        this.lines = [];
        this.shapes = [];
        this.selectedPoint = null;
        this.saveState();
        this.redraw();
    }
}

// Initialize the application when the page loads
window.addEventListener('load', () => {
    new InfiniteGridDrawing();
});