import express from 'express';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { Admin, User, Course } from '../models/models.js';
import { 
    authenticateAdmin, 
    generateAdminToken, 
    authenticateUserOrAdmin 
} from '../middleware/auth.js';

// Load environment variables
dotenv.config();

const router = express.Router();
const BCRYPT_SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 10;

// Admin Registration
router.post('/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        // Validate required fields
        if (!name || !email || !password) {
            return res.status(400).json({ 
                error: 'Name, email, and password are required' 
            });
        }

        // Check if admin already exists
        const existingAdmin = await Admin.findOne({ email });
        if (existingAdmin) {
            return res.status(400).json({ 
                error: 'Admin with this email already exists' 
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

        // Create new admin
        const newAdmin = new Admin({
            name,
            email,
            password: hashedPassword
        });

        await newAdmin.save();

        // Generate token
        const token = generateAdminToken(newAdmin._id, newAdmin.email);

        res.status(201).json({
            message: 'Admin registered successfully',
            token,
            admin: {
                id: newAdmin._id,
                name: newAdmin.name,
                email: newAdmin.email
            }
        });
    } catch (error) {
        console.error('Admin registration error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Admin Login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate required fields
        if (!email || !password) {
            return res.status(400).json({ 
                error: 'Email and password are required' 
            });
        }

        // Find admin
        const admin = await Admin.findOne({ email });
        if (!admin) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Verify password
        const isPasswordValid = await bcrypt.compare(password, admin.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate token
        const token = generateAdminToken(admin._id, admin.email);

        res.json({
            message: 'Login successful',
            token,
            admin: {
                id: admin._id,
                name: admin.name,
                email: admin.email
            }
        });
    } catch (error) {
        console.error('Admin login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Admin Profile
router.get('/profile', authenticateAdmin, async (req, res) => {
    try {
        const admin = await Admin.findById(req.admin.adminId).select('-password');
        if (!admin) {
            return res.status(404).json({ error: 'Admin not found' });
        }

        res.json({
            admin: {
                id: admin._id,
                name: admin.name,
                email: admin.email
            }
        });
    } catch (error) {
        console.error('Get admin profile error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Create Course
router.post('/courses', authenticateAdmin, async (req, res) => {
    try {
        const { title, description, tags } = req.body;

        // Validate required fields
        if (!title || !description) {
            return res.status(400).json({ 
                error: 'Title and description are required' 
            });
        }

        // Create new course
        const newCourse = new Course({
            title,
            description,
            tags: tags || [],
            createdBy: req.admin.adminId,
            enrolledUsers: []
        });

        await newCourse.save();

        // Populate the createdBy field for response
        const populatedCourse = await Course.findById(newCourse._id)
            .populate('createdBy', 'name email');

        res.status(201).json({
            message: 'Course created successfully',
            course: populatedCourse
        });
    } catch (error) {
        console.error('Create course error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get All Courses (Admin can see all courses)
router.get('/courses', authenticateAdmin, async (req, res) => {
    try {
        const courses = await Course.find()
            .populate('createdBy', 'name email')
            .populate('enrolledUsers', 'name email');

        res.json({
            courses,
            total: courses.length
        });
    } catch (error) {
        console.error('Get courses error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Courses Created by This Admin
router.get('/my-courses', authenticateAdmin, async (req, res) => {
    try {
        const courses = await Course.find({ createdBy: req.admin.adminId })
            .populate('createdBy', 'name email')
            .populate('enrolledUsers', 'name email');

        res.json({
            courses,
            total: courses.length
        });
    } catch (error) {
        console.error('Get admin courses error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Update Course
router.put('/courses/:courseId', authenticateAdmin, async (req, res) => {
    try {
        const { courseId } = req.params;
        const { title, description, tags } = req.body;

        // Find course and check if admin owns it
        const course = await Course.findById(courseId);
        if (!course) {
            return res.status(404).json({ error: 'Course not found' });
        }

        if (course.createdBy.toString() !== req.admin.adminId.toString()) {
            return res.status(403).json({ 
                error: 'You can only update courses you created' 
            });
        }

        // Update course
        const updatedCourse = await Course.findByIdAndUpdate(
            courseId,
            {
                ...(title && { title }),
                ...(description && { description }),
                ...(tags && { tags })
            },
            { new: true }
        ).populate('createdBy', 'name email')
         .populate('enrolledUsers', 'name email');

        res.json({
            message: 'Course updated successfully',
            course: updatedCourse
        });
    } catch (error) {
        console.error('Update course error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Delete Course
router.delete('/courses/:courseId', authenticateAdmin, async (req, res) => {
    try {
        const { courseId } = req.params;

        // Find course and check if admin owns it
        const course = await Course.findById(courseId);
        if (!course) {
            return res.status(404).json({ error: 'Course not found' });
        }

        if (course.createdBy.toString() !== req.admin.adminId.toString()) {
            return res.status(403).json({ 
                error: 'You can only delete courses you created' 
            });
        }

        // Remove course from enrolled users
        await User.updateMany(
            { enrolledCourses: courseId },
            { $pull: { enrolledCourses: courseId } }
        );

        // Delete course
        await Course.findByIdAndDelete(courseId);

        res.json({ message: 'Course deleted successfully' });
    } catch (error) {
        console.error('Delete course error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get All Users
router.get('/users', authenticateAdmin, async (req, res) => {
    try {
        const users = await User.find()
            .select('-password')
            .populate('enrolledCourses', 'title description');

        res.json({
            users,
            total: users.length
        });
    } catch (error) {
        console.error('Get users error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get User by ID
router.get('/users/:userId', authenticateAdmin, async (req, res) => {
    try {
        const { userId } = req.params;
        
        const user = await User.findById(userId)
            .select('-password')
            .populate('enrolledCourses', 'title description tags');
            
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({ user });
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Course Enrollment Statistics
router.get('/stats/enrollments', authenticateAdmin, async (req, res) => {
    try {
        const totalUsers = await User.countDocuments();
        const totalCourses = await Course.countDocuments();
        const coursesCreatedByAdmin = await Course.countDocuments({ 
            createdBy: req.admin.adminId 
        });

        // Get enrollment stats for admin's courses
        const adminCourses = await Course.find({ createdBy: req.admin.adminId })
            .populate('enrolledUsers', '_id');

        const totalEnrollmentsInAdminCourses = adminCourses.reduce(
            (total, course) => total + course.enrolledUsers.length, 0
        );

        res.json({
            stats: {
                totalUsers,
                totalCourses,
                coursesCreatedByYou: coursesCreatedByAdmin,
                totalEnrollmentsInYourCourses: totalEnrollmentsInAdminCourses
            }
        });
    } catch (error) {
        console.error('Get enrollment stats error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
