const gCanvas = document.getElementById('graphCanvas');
        const gCtx = gCanvas.getContext('2d');
        
        function getCoeffs() {
            return {
                a1: parseFloat(document.getElementById('a1').value) || 0,
                b1: parseFloat(document.getElementById('b1').value) || 0,
                c1: parseFloat(document.getElementById('c1').value) || 0,
                a2: parseFloat(document.getElementById('a2').value) || 0,
                b2: parseFloat(document.getElementById('b2').value) || 0,
                c2: parseFloat(document.getElementById('c2').value) || 0
            };
        }
        
        function drawGraph() {
            const co = getCoeffs();
            const W = 480, H = 360;
            const scale = 20; // pixels per unit
            const originX = W/2, originY = H/2;
            
            gCtx.clearRect(0, 0, W, H);
            
            // Draw grid
            gCtx.strokeStyle = '#e2e8f0';
            gCtx.lineWidth = 1;
            for (let i = -12; i <= 12; i++) {
                let px = originX + i * scale;
                let py = originY + i * scale;
                gCtx.beginPath(); gCtx.moveTo(px, 0); gCtx.lineTo(px, H); gCtx.stroke();
                gCtx.beginPath(); gCtx.moveTo(0, py); gCtx.lineTo(W, py); gCtx.stroke();
            }
            
            // Draw axes
            gCtx.strokeStyle = '#0f172a';
            gCtx.lineWidth = 2;
            gCtx.beginPath(); gCtx.moveTo(0, originY); gCtx.lineTo(W, originY); gCtx.stroke();
            gCtx.beginPath(); gCtx.moveTo(originX, 0); gCtx.lineTo(originX, H); gCtx.stroke();
            
            // Draw a line given a1x + b1y + c1 = 0
            function drawLine(a, b, c, color) {
                gCtx.strokeStyle = color;
                gCtx.lineWidth = 3;
                gCtx.beginPath();
                let first = true;
                for (let px = 0; px <= W; px += 2) {
                    let x = (px - originX) / scale;
                    if (Math.abs(b) < 1e-9) {
                        // vertical line: x = -c/a
                        if (Math.abs(a) < 1e-9) continue;
                        x = -c / a;
                        let px2 = originX + x * scale;
                        if (px2 < 0 || px2 > W) continue;
                        if (first) { gCtx.moveTo(px2, 0); first = false; }
                        else { gCtx.lineTo(px2, H); }
                        gCtx.stroke();
                        return;
                    }
                    let y = (-c - a * x) / b;
                    let py = originY - y * scale;
                    if (first) { gCtx.moveTo(px, py); first = false; }
                    else { gCtx.lineTo(px, py); }
                }
                gCtx.stroke();
            }
            
            drawLine(co.a1, co.b1, co.c1, '#3b82f6');
            drawLine(co.a2, co.b2, co.c2, '#ef4444');
            
            // Determine nature of solution
            const eps = 1e-9;
            let resultText = '';
            let resultColor = '#0f172a';
            
            if (Math.abs(co.a2) < eps && Math.abs(co.b2) < eps) {
                resultText = 'Invalid Equation 2';
                resultColor = '#ef4444';
            } else if (Math.abs(co.a1) < eps && Math.abs(co.b1) < eps) {
                resultText = 'Invalid Equation 1';
                resultColor = '#ef4444';
            } else {
                const ratioA = Math.abs(co.a2) < eps ? Infinity : co.a1 / co.a2;
                const ratioB = Math.abs(co.b2) < eps ? Infinity : co.b1 / co.b2;
                const ratioC = Math.abs(co.c2) < eps ? Infinity : co.c1 / co.c2;
                
                const eqA = Math.abs(ratioA - ratioB) < 1e-6;
                const eqC = Math.abs(ratioA - ratioC) < 1e-6;
                
                if (!eqA) {
                    resultText = '✅ Unique Solution (Intersecting Lines)';
                    resultColor = '#16a34a';
                } else if (eqA && eqC) {
                    resultText = '♾️ Infinitely Many Solutions (Coincident Lines)';
                    resultColor = '#2563eb';
                } else {
                    resultText = '🚫 No Solution (Parallel Lines)';
                    resultColor = '#dc2626';
                }
            }
            
            document.getElementById('graphResult').textContent = resultText;
            document.getElementById('graphResult').style.color = resultColor;
        }
        
        // Attach event listeners
        ['a1','b1','c1','a2','b2','c2'].forEach(id => {
            document.getElementById(id).addEventListener('input', drawGraph);
        });
        
        drawGraph();
    