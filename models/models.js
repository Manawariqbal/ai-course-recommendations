import mongoose from "mongoose";

const AdminSchema=new mongoose.Schema({
    name: String,
    email: { type: String, unique: true },
    password: String
});
const UserSchema=new mongoose.Schema({
    name: String,
    email: { type: String, unique: true },
    password: String,
    interests: [String],
    enrolledCourses: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Course' }]
})
const CourseSchema = new mongoose.Schema({
    title: String,
    description: String,
    tags: [String],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    enrolledUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
});
export const Admin = mongoose.model('Admin', AdminSchema);
export const User = mongoose.model('User', UserSchema);
export const Course = mongoose.model('Course', CourseSchema);