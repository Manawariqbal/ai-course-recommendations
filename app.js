import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import dotenv from 'dotenv';
import './db.js'; // Initialize database connection
import adminRoutes from './routes/admin.js';
import userRoutes from './routes/user.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';

// Middleware Configuration
// CORS Configuration
app.use(cors({
    origin: NODE_ENV === 'production' ? CORS_ORIGIN : '*',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

// Body Parser Middleware
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));

// Request Logging Middleware (for development)
if (NODE_ENV === 'development') {
    app.use((req, res, next) => {
        console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
        next();
    });
}

// Health Check Endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK',
        message: 'AI Course Recommender API is running',
        timestamp: new Date().toISOString(),
        environment: NODE_ENV
    });
});

// API Routes
app.use('/api/admin', adminRoutes);
app.use('/api/users', userRoutes);

// Root Endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to AI Course Recommender API',
        version: '1.0.0',
        endpoints: {
            health: '/health',
            admin: {
                base: '/api/admin',
                auth: {
                    register: 'POST /api/admin/register',
                    login: 'POST /api/admin/login',
                    profile: 'GET /api/admin/profile'
                },
                courses: {
                    create: 'POST /api/admin/courses',
                    getAll: 'GET /api/admin/courses',
                    getMine: 'GET /api/admin/my-courses',
                    update: 'PUT /api/admin/courses/:courseId',
                    delete: 'DELETE /api/admin/courses/:courseId'
                },
                users: {
                    getAll: 'GET /api/admin/users',
                    getById: 'GET /api/admin/users/:userId'
                },
                stats: {
                    enrollments: 'GET /api/admin/stats/enrollments'
                }
            },
            users: {
                base: '/api/users',
                auth: {
                    register: 'POST /api/users/register',
                    login: 'POST /api/users/login',
                    profile: 'GET /api/users/profile',
                    updateProfile: 'PUT /api/users/profile'
                },
                courses: {
                    browse: 'GET /api/users/courses',
                    getDetails: 'GET /api/users/courses/:courseId',
                    getEnrolled: 'GET /api/users/my-courses',
                    enroll: 'POST /api/users/courses/:courseId/enroll',
                    unenroll: 'DELETE /api/users/courses/:courseId/enroll'
                },
                recommendations: 'GET /api/users/recommendations',
                interests: 'PUT /api/users/interests'
            }
        },
        documentation: 'Visit the endpoints above for API usage'
    });
});

// 404 Handler for Undefined Routes
app.use('*', (req, res) => {
    res.status(404).json({
        error: 'Route not found',
        message: `The endpoint ${req.method} ${req.originalUrl} does not exist`,
        availableEndpoints: {
            health: 'GET /health',
            root: 'GET /',
            admin: 'GET|POST|PUT|DELETE /api/admin/*',
            users: 'GET|POST|PUT|DELETE /api/users/*'
        }
    });
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error('Global Error Handler:', err);

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        const errors = Object.values(err.errors).map(error => error.message);
        return res.status(400).json({
            error: 'Validation Error',
            message: errors.join(', ')
        });
    }

    // Mongoose duplicate key error
    if (err.code === 11000) {
        const field = Object.keys(err.keyValue)[0];
        return res.status(400).json({
            error: 'Duplicate Error',
            message: `${field} already exists`
        });
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
            error: 'Invalid Token',
            message: 'Please provide a valid authentication token'
        });
    }

    if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
            error: 'Token Expired',
            message: 'Authentication token has expired'
        });
    }

    // Cast error (invalid ObjectId)
    if (err.name === 'CastError') {
        return res.status(400).json({
            error: 'Invalid ID',
            message: 'Invalid resource ID provided'
        });
    }

    // Default error
    res.status(err.status || 500).json({
        error: 'Internal Server Error',
        message: NODE_ENV === 'development' ? err.message : 'Something went wrong',
        ...(NODE_ENV === 'development' && { stack: err.stack })
    });
});

// Graceful Shutdown Handler
process.on('SIGTERM', () => {
    console.log('SIGTERM received. Shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received. Shutting down gracefully...');
    process.exit(0);
});

// Start Server
app.listen(PORT, () => {
    console.log(`
🚀 AI Course Recommender API Server Started
📡 Environment: ${NODE_ENV}
🌐 Server running on: http://localhost:${PORT}
📋 Health check: http://localhost:${PORT}/health
📚 API Documentation: http://localhost:${PORT}/

Available Endpoints:
👤 User API: http://localhost:${PORT}/api/users
🛡️  Admin API: http://localhost:${PORT}/api/admin

${NODE_ENV === 'development' ? '🔧 Development mode - CORS enabled for all origins' : '🔒 Production mode - CORS restricted'}
    `);
});

export default app;