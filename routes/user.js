import express from 'express';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { Admin, User, Course } from '../models/models.js';
import { 
    authenticateUser, 
    generateUserToken, 
    authenticateUserOrAdmin 
} from '../middleware/auth.js';

// Load environment variables
dotenv.config();

const router = express.Router();
const BCRYPT_SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 10;

// User Registration
router.post('/register', async (req, res) => {
    try {
        const { name, email, password, interests } = req.body;

        // Validate required fields
        if (!name || !email || !password) {
            return res.status(400).json({ 
                error: 'Name, email, and password are required' 
            });
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({ 
                error: 'Please provide a valid email address' 
            });
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ 
                error: 'User with this email already exists' 
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

        // Create new user
        const newUser = new User({
            name,
            email,
            password: hashedPassword,
            interests: interests || [],
            enrolledCourses: []
        });

        await newUser.save();

        // Generate token
        const token = generateUserToken(newUser._id, newUser.email);

        res.status(201).json({
            message: 'User registered successfully',
            token,
            user: {
                id: newUser._id,
                name: newUser.name,
                email: newUser.email,
                interests: newUser.interests
            }
        });
    } catch (error) {
        console.error('User registration error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// User Login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate required fields
        if (!email || !password) {
            return res.status(400).json({ 
                error: 'Email and password are required' 
            });
        }

        // Find user
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Verify password
        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        // Generate token
        const token = generateUserToken(user._id, user.email);

        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                interests: user.interests,
                enrolledCoursesCount: user.enrolledCourses.length
            }
        });
    } catch (error) {
        console.error('User login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get User Profile
router.get('/profile', authenticateUser, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId)
            .select('-password')
            .populate('enrolledCourses', 'title description tags');
            
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                interests: user.interests,
                enrolledCourses: user.enrolledCourses
            }
        });
    } catch (error) {
        console.error('Get user profile error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Update User Profile
router.put('/profile', authenticateUser, async (req, res) => {
    try {
        const { name, interests } = req.body;
        const updateData = {};

        if (name) updateData.name = name;
        if (interests && Array.isArray(interests)) updateData.interests = interests;

        const updatedUser = await User.findByIdAndUpdate(
            req.user.userId,
            updateData,
            { new: true }
        ).select('-password').populate('enrolledCourses', 'title description tags');

        if (!updatedUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            message: 'Profile updated successfully',
            user: {
                id: updatedUser._id,
                name: updatedUser.name,
                email: updatedUser.email,
                interests: updatedUser.interests,
                enrolledCourses: updatedUser.enrolledCourses
            }
        });
    } catch (error) {
        console.error('Update user profile error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get All Available Courses
router.get('/courses', authenticateUser, async (req, res) => {
    try {
        const { page = 1, limit = 10, tags, search } = req.query;
        const pageNum = parseInt(page);
        const limitNum = parseInt(limit);
        const skip = (pageNum - 1) * limitNum;

        // Build filter query
        let filter = {};
        
        if (tags) {
            const tagArray = tags.split(',').map(tag => tag.trim());
            filter.tags = { $in: tagArray };
        }

        if (search) {
            filter.$or = [
                { title: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } }
            ];
        }

        const courses = await Course.find(filter)
            .populate('createdBy', 'name email')
            .skip(skip)
            .limit(limitNum)
            .sort({ _id: -1 });

        const total = await Course.countDocuments(filter);

        res.json({
            courses,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                pages: Math.ceil(total / limitNum)
            }
        });
    } catch (error) {
        console.error('Get courses error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Course Recommendations
router.get('/recommendations', authenticateUser, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Simple recommendation algorithm based on user interests and tags
        let recommendedCourses = [];

        if (user.interests && user.interests.length > 0) {
            // Find courses that match user's interests
            recommendedCourses = await Course.find({
                tags: { $in: user.interests },
                _id: { $nin: user.enrolledCourses } // Exclude already enrolled courses
            })
            .populate('createdBy', 'name email')
            .limit(10)
            .sort({ _id: -1 });
        }

        // If no interest-based recommendations, get popular courses
        if (recommendedCourses.length === 0) {
            recommendedCourses = await Course.find({
                _id: { $nin: user.enrolledCourses }
            })
            .populate('createdBy', 'name email')
            .sort({ enrolledUsers: -1 })
            .limit(10);
        }

        res.json({
            message: 'Course recommendations based on your interests',
            recommendations: recommendedCourses,
            basedOn: user.interests.length > 0 ? 'interests' : 'popularity'
        });
    } catch (error) {
        console.error('Get recommendations error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Enroll in a Course
router.post('/courses/:courseId/enroll', authenticateUser, async (req, res) => {
    try {
        const { courseId } = req.params;

        // Check if course exists
        const course = await Course.findById(courseId);
        if (!course) {
            return res.status(404).json({ error: 'Course not found' });
        }

        // Check if user is already enrolled
        const user = await User.findById(req.user.userId);
        if (user.enrolledCourses.includes(courseId)) {
            return res.status(400).json({ error: 'Already enrolled in this course' });
        }

        // Add course to user's enrolled courses
        await User.findByIdAndUpdate(
            req.user.userId,
            { $addToSet: { enrolledCourses: courseId } }
        );

        // Add user to course's enrolled users
        await Course.findByIdAndUpdate(
            courseId,
            { $addToSet: { enrolledUsers: req.user.userId } }
        );

        res.json({
            message: 'Successfully enrolled in the course',
            courseId,
            courseTitle: course.title
        });
    } catch (error) {
        console.error('Course enrollment error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Unenroll from a Course
router.delete('/courses/:courseId/enroll', authenticateUser, async (req, res) => {
    try {
        const { courseId } = req.params;

        // Check if course exists
        const course = await Course.findById(courseId);
        if (!course) {
            return res.status(404).json({ error: 'Course not found' });
        }

        // Check if user is enrolled
        const user = await User.findById(req.user.userId);
        if (!user.enrolledCourses.includes(courseId)) {
            return res.status(400).json({ error: 'Not enrolled in this course' });
        }

        // Remove course from user's enrolled courses
        await User.findByIdAndUpdate(
            req.user.userId,
            { $pull: { enrolledCourses: courseId } }
        );

        // Remove user from course's enrolled users
        await Course.findByIdAndUpdate(
            courseId,
            { $pull: { enrolledUsers: req.user.userId } }
        );

        res.json({
            message: 'Successfully unenrolled from the course',
            courseId,
            courseTitle: course.title
        });
    } catch (error) {
        console.error('Course unenrollment error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Enrolled Courses
router.get('/my-courses', authenticateUser, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId)
            .populate({
                path: 'enrolledCourses',
                populate: {
                    path: 'createdBy',
                    select: 'name email'
                }
            });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            enrolledCourses: user.enrolledCourses,
            total: user.enrolledCourses.length
        });
    } catch (error) {
        console.error('Get enrolled courses error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get Course Details
router.get('/courses/:courseId', authenticateUser, async (req, res) => {
    try {
        const { courseId } = req.params;
        
        const course = await Course.findById(courseId)
            .populate('createdBy', 'name email')
            .populate('enrolledUsers', 'name email');
            
        if (!course) {
            return res.status(404).json({ error: 'Course not found' });
        }

        // Check if user is enrolled
        const user = await User.findById(req.user.userId);
        const isEnrolled = user.enrolledCourses.includes(courseId);

        res.json({
            course: {
                ...course.toObject(),
                isEnrolled,
                enrollmentCount: course.enrolledUsers.length
            }
        });
    } catch (error) {
        console.error('Get course details error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Update User Interests
router.put('/interests', authenticateUser, async (req, res) => {
    try {
        const { interests } = req.body;

        if (!interests || !Array.isArray(interests)) {
            return res.status(400).json({ 
                error: 'Interests must be provided as an array' 
            });
        }

        const updatedUser = await User.findByIdAndUpdate(
            req.user.userId,
            { interests },
            { new: true }
        ).select('-password');

        if (!updatedUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            message: 'Interests updated successfully',
            interests: updatedUser.interests
        });
    } catch (error) {
        console.error('Update interests error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;