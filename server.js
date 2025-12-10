// server.js - 齐祺渔锅订台系统后端服务（支持多店底部信息）
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const app = express();

// 确保上传目录存在
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// 配置multer处理文件上传
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadsDir);
    },
    filename: function (req, file, cb) {
        const uniqueName = uuidv4() + path.extname(file.originalname);
        cb(null, uniqueName);
    }
});
const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 限制5MB
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (extname && mimetype) {
            return cb(null, true);
        } else {
            cb(new Error('只允许上传图片文件（JPEG、PNG、GIF）'));
        }
    }
});

// 内存中存储订台数据（实际生产环境请使用数据库）
const bookings = new Map();

// 中间件
app.use(express.json());
app.use(express.static('public')); // 静态文件服务
app.use('/uploads', express.static(uploadsDir)); // 提供上传的图片访问

// 跨域支持
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    next();
});

// 1. 图片上传接口
app.post('/api/upload', upload.single('headerImage'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ 
                success: false, 
                message: '没有上传文件' 
            });
        }
        
        // 构建图片访问URL
        const imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
        
        console.log(`图片上传成功: ${req.file.filename}`);
        res.json({
            success: true,
            imageUrl: imageUrl,
            message: '上传成功'
        });
    } catch (error) {
        console.error('上传错误:', error);
        res.status(500).json({
            success: false,
            message: '服务器处理上传时出错: ' + error.message
        });
    }
});

// 2. 创建订台记录并生成分享链接（已支持底部信息）
app.post('/api/create-booking', (req, res) => {
    try {
        const bookingData = req.body;
        const bookingId = uuidv4().substring(0, 8); // 生成短ID
        
        // 添加创建时间和ID
        bookingData.createdAt = new Date().toISOString();
        bookingData.id = bookingId;
        
        // 确保底部信息字段存在（兼容旧版本）
        if (!bookingData.footerTitle) {
            bookingData.footerTitle = bookingData.title || '齐祺渔锅';
        }
        if (!bookingData.footerSubtitle) {
            bookingData.footerSubtitle = bookingData.subtitle || '一个吃鱼的地方';
        }
        
        // 存储到内存
        bookings.set(bookingId, bookingData);
        
        // 生成分享链接
        const shareUrl = `${req.protocol}://${req.get('host')}/booking.html?id=${bookingId}`;
        
        console.log(`创建订台记录: ${bookingId} - ${bookingData.title}`);
        console.log(`底部信息: ${bookingData.footerTitle} - ${bookingData.footerSubtitle}`);
        
        res.json({
            success: true,
            bookingId: bookingId,
            shareUrl: shareUrl,
            message: '订台信息已保存'
        });
    } catch (error) {
        console.error('创建订台错误:', error);
        res.status(500).json({
            success: false,
            message: '保存订台信息时出错: ' + error.message
        });
    }
});

// 3. 获取订台数据（供客人查看）
app.get('/api/booking/:id', (req, res) => {
    const bookingId = req.params.id;
    const bookingData = bookings.get(bookingId);
    
    if (!bookingData) {
        return res.status(404).json({
            success: false,
            message: '订台信息不存在或已过期'
        });
    }
    
    res.json({
        success: true,
        data: bookingData
    });
});

// 4. 提供完整的客人查看页面
app.get('/booking', (req, res) => {
    const bookingId = req.query.id;
    const bookingData = bookings.get(bookingId);
    
    if (!bookingData) {
        return res.send(`
            <!DOCTYPE html>
            <html>
            <head><title>订台信息不存在</title></head>
            <body style="text-align:center;padding:50px;">
                <h1>订台信息不存在或已过期</h1>
                <p>请检查链接是否正确，或联系商家重新发送订台信息。</p>
            </body>
            </html>
        `);
    }
    
    // 生成完整的HTML页面
    const html = `
    <!DOCTYPE html>
    <html lang="zh-CN">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${bookingData.title} - 订台信息</title>
        <style>
            /* 这里可以内联CSS样式，确保页面独立 */
            body { font-family: Arial, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
            .container { max-width: 800px; margin: 0 auto; background: white; border-radius: 15px; padding: 30px; box-shadow: 0 5px 15px rgba(0,0,0,0.1); }
            .header { background: linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.7))${bookingData.headerImageUrl ? `, url('${bookingData.headerImageUrl}')` : ''}; background-size: cover; height: 250px; display: flex; align-items: center; justify-content: center; color: white; text-align: center; border-radius: 10px; margin-bottom: 30px; }
            .header h1 { font-size: 2.5em; margin: 0; text-shadow: 2px 2px 5px rgba(0,0,0,0.5); }
            .header p { font-size: 1.2em; opacity: 0.9; margin-top: 10px; }
            .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; }
            .info-item { border-bottom: 1px solid #eee; padding-bottom: 15px; }
            .info-label { color: #666; font-size: 14px; margin-bottom: 5px; }
            .info-value { font-size: 18px; font-weight: bold; }
            .footer { text-align: center; padding: 30px; background: #2c3e50; color: white; border-radius: 10px; margin-top: 30px; }
            .footer h3 { color: #f1c40f; margin-bottom: 10px; }
            .links { display: flex; justify-content: center; gap: 20px; margin-top: 30px; }
            .link-btn { padding: 15px 30px; background: black; color: white; text-decoration: none; border-radius: 50px; font-weight: bold; }
            .link-btn.location { background: white; color: black; border: 2px solid black; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <div>
                    <h1>${bookingData.title}</h1>
                    <p>${bookingData.subtitle}</p>
                </div>
            </div>
            
            <div class="info-grid">
                <div class="info-item">
                    <div class="info-label">预定贵宾</div>
                    <div class="info-value">${bookingData.guest}</div>
                </div>
                <div class="info-item">
                    <div class="info-label">房间号</div>
                    <div class="info-value">${bookingData.room}</div>
                </div>
                <div class="info-item">
                    <div class="info-label">用餐时间</div>
                    <div class="info-value">${bookingData.time}</div>
                </div>
                <div class="info-item">
                    <div class="info-label">用餐人数</div>
                    <div class="info-value">${bookingData.people}</div>
                </div>
                <div class="info-item" style="grid-column: 1 / span 2;">
                    <div class="info-label">用餐日期</div>
                    <div class="info-value">${bookingData.date} (周${new Date(bookingData.date).getDay()})</div>
                </div>
            </div>
            
            <div class="footer">
                <h3>${bookingData.footerTitle}</h3>
                <p>${bookingData.footerSubtitle}</p>
                <p><i class="fas fa-heart"></i> 全体员工恭候您的光临 <i class="fas fa-heart"></i></p>
            </div>
            
            <div class="links">
                <a href="https://surl.amap.com/3IS8j4hr1w6KO" class="link-btn location" target="_blank">店铺位置</a>
                <a href="tel:0371-55505139" class="link-btn">联系我们</a>
            </div>
        </div>
        
        <script>
            // 简单获取星期几
            function getWeekDay(dateStr) {
                const days = ['日', '一', '二', '三', '四', '五', '六'];
                const date = new Date(dateStr);
                return days[date.getDay()];
            }
            // 更新日期显示
            const dateElement = document.querySelector('.info-item:nth-child(5) .info-value');
            if (dateElement && '${bookingData.date}') {
                dateElement.textContent = '${bookingData.date}' + ' (周' + getWeekDay('${bookingData.date}') + ')';
            }
        </script>
    </body>
    </html>
    `;
    
    res.send(html);
});

// 5. 提供一个简单的数据查看页面（用于测试）
app.get('/view-bookings', (req, res) => {
    const bookingList = Array.from(bookings.entries()).map(([id, data]) => ({
        id,
        title: data.title,
        guest: data.guest,
        footerTitle: data.footerTitle,
        date: data.date,
        createdAt: data.createdAt
    }));
    
    res.send(`
        <h1>当前存储的订台记录（共${bookings.size}条）</h1>
        <ul>
            ${bookingList.map(item => `
                <li>
                    <strong>${item.title}</strong> - ${item.guest} (${item.date})<br>
                    底部标题: ${item.footerTitle}<br>
                    链接: <a href="/booking?id=${item.id}">查看页面</a> | 
                    ID: ${item.id}
                </li>
            `).join('')}
        </ul>
    `);
});

// 6. 健康检查接口
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        bookingsCount: bookings.size,
        timestamp: new Date().toISOString()
    });
});

// 错误处理中间件
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({
        success: false,
        message: '服务器内部错误',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

// 启动服务器
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`
    ========================================
    齐祺渔锅订台系统后端服务已启动！
    地址: http://localhost:${PORT}
    
    主要接口:
    - POST /api/upload          # 上传图片
    - POST /api/create-booking  # 创建订台（支持底部信息）
    - GET  /api/booking/:id     # 获取订台数据
    - GET  /booking?id=xxx      # 客人查看页面
    
    测试页面:
    - /view-bookings           # 查看所有订台记录
    - /health                  # 服务健康检查
    ========================================
    `);
});