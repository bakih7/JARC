const authService = require('./auth.service');
const passwordResetService = require('./passwordReset.service');

async function register(req, res, next) {
    try {
        const user = await authService.registerUser(req.body);
        res.status(201).json({ message: 'Account created successfully', user });
    } catch (error) {
        next(error);
    }
}

async function login(req, res, next) {
    try {
        const result = await authService.loginUser(req.body);
        res.status(200).json({ message: 'Login successful', ...result });
    } catch (error) {
        next(error);
    }
}

async function forgotPassword(req, res, next) {
    try {
        const result = await passwordResetService.requestPasswordReset(req.body);
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

async function resetPassword(req, res, next) {
    try {
        const result = await passwordResetService.resetPassword(req.body);
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

async function changePassword(req, res, next) {
    try {
        const result = await authService.changePassword(req.user.id, req.body);
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

async function deleteAccount(req, res, next) {
    try {
        const result = await authService.deleteAccount(req.user.id, req.body);
        res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

module.exports = {
    register,
    login,
    forgotPassword,
    resetPassword,
    changePassword,
    deleteAccount
};
