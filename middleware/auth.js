import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { User, Admin } from '../models/models.js';

// Load environment variables
dotenv.config();

export const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';
const JWT_EXPIRY = process.env.JWT_EXPIRY || '24h';

// Middleware to authenticate JWT token
export const authenticateToken = async (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

        if (!token) {
            return res.status(401).json({ error: 'Access token required' });
        }

        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        next();
    } catch (error) {
        return res.status(403).json({ error: 'Invalid or expired token' });
    }
};

// Middleware to authenticate user and add user info to request
export const authenticateUser = async (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];

        if (!token) {
            return res.status(401).json({ error: 'Access token required' });
        }

        const decoded = jwt.verify(token, JWT_SECRET);
        
        // Check if user exists and is a regular user
        const user = await User.findById(decoded.userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        req.user = {
            userId: user._id,
            email: user.email,
            name: user.name,
            type: 'user'
        };
        
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(403).json({ error: 'Invalid token' });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(403).json({ error: 'Token expired' });
        }
        return res.status(500).json({ error: 'Authentication failed' });
    }
};

// Middleware to authenticate admin and add admin info to request
export const authenticateAdmin = async (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];

        if (!token) {
            return res.status(401).json({ error: 'Access token required' });
        }

        const decoded = jwt.verify(token, JWT_SECRET);
        
        // Check if admin exists
        const admin = await Admin.findById(decoded.adminId);
        if (!admin) {
            return res.status(404).json({ error: 'Admin not found' });
        }

        req.admin = {
            adminId: admin._id,
            email: admin.email,
            name: admin.name,
            type: 'admin'
        };
        
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(403).json({ error: 'Invalid token' });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(403).json({ error: 'Token expired' });
        }
        return res.status(500).json({ error: 'Admin authentication failed' });
    }
};

// Utility function to generate JWT token for users
export const generateUserToken = (userId, email) => {
    return jwt.sign(
        { userId, email, type: 'user' },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRY }
    );
};

// Utility function to generate JWT token for admins
export const generateAdminToken = (adminId, email) => {
    return jwt.sign(
        { adminId, email, type: 'admin' },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRY }
    );
};

// Middleware to check if request is from authenticated user or admin
export const authenticateUserOrAdmin = async (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1];

        if (!token) {
            return res.status(401).json({ error: 'Access token required' });
        }

        const decoded = jwt.verify(token, JWT_SECRET);
        
        if (decoded.type === 'user') {
            const user = await User.findById(decoded.userId);
            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }
            req.user = {
                userId: user._id,
                email: user.email,
                name: user.name,
                type: 'user'
            };
        } else if (decoded.type === 'admin') {
            const admin = await Admin.findById(decoded.adminId);
            if (!admin) {
                return res.status(404).json({ error: 'Admin not found' });
            }
            req.admin = {
                adminId: admin._id,
                email: admin.email,
                name: admin.name,
                type: 'admin'
            };
        } else {
            return res.status(403).json({ error: 'Invalid token type' });
        }
        
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(403).json({ error: 'Invalid token' });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(403).json({ error: 'Token expired' });
        }
        return res.status(500).json({ error: 'Authentication failed' });
    }
};
