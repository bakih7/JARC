
const loginForm = document.querySelector('#login-form');
const registerForm = document.querySelector('#register-form');
const forgotPasswordForm = document.querySelector('#forgot-password-form');
const resetPasswordForm = document.querySelector('#reset-password-form');

// LOGIN
if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const message = document.querySelector('#message');
    message.textContent = 'Signing in...';

    try {
      const form = new FormData(loginForm);
      const selectedRole = String(form.get('role') || '').trim();

      if (!selectedRole) {
        message.textContent = 'Please select your account type before continuing.';
        return;
      }

      const result = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: form.get('email'),
          password: form.get('password'),
          role: selectedRole
        })
      });

      localStorage.setItem('jobhub_token', result.token);
      localStorage.setItem('jobhub_user', JSON.stringify(result.user));

      message.textContent = 'Login successful. Opening your workspace...';

      if (result.user?.role === 'applicant') {
        window.location.href = 'applicant/dashboard.html';

      } else if (result.user?.role === 'employer') {
        window.location.href = 'employer/dashboard.html';

      } else {
        message.textContent = 'Unsupported account role.';
      }

    } catch (error) {
      message.textContent = error.message;
    }
  });
}


// REGISTRATION
if (registerForm) {
  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const message = document.querySelector('#message');
    message.textContent = 'Creating your account...';

    try {
      const form = new FormData(registerForm);
      const password = String(form.get('password') || '');
      const strengthError = validateStrongPassword(password);
      if (strengthError) {
        message.textContent = strengthError;
        return;
      }

      const result = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: form.get('full_name'),
          email: form.get('email'),
          password,
          role: form.get('role')
        })
      });

      message.textContent =
        result.message || 'Account created. You can now sign in.';

      registerForm.reset();

    } catch (error) {
      message.textContent = error.message;
    }
  });
}

function setFormMessage(el, text, type = '') {
  if (!el) return;
  el.textContent = text;
  el.classList.remove('is-success', 'is-error');
  if (type === 'success') el.classList.add('is-success');
  if (type === 'error') el.classList.add('is-error');
}

function validateStrongPassword(password) {
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must include at least one number.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Password must include at least one special character.';
  return null;
}

document.querySelectorAll('[data-toggle-password]').forEach((button) => {
  button.addEventListener('click', () => {
    const targetId = button.getAttribute('data-toggle-password');
    const input = document.getElementById(targetId);
    if (!input) return;
    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';
    button.textContent = isPassword ? 'Hide' : 'Show';
    button.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
  });
});

// FORGOT PASSWORD
if (forgotPasswordForm) {
  forgotPasswordForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const message = document.querySelector('#message');
    const submitBtn = forgotPasswordForm.querySelector('button[type="submit"]');
    const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    const form = new FormData(forgotPasswordForm);
    const email = String(form.get('email') || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormMessage(message, 'Please enter a valid email address.', 'error');
      return;
    }

    setFormMessage(message, 'Sending reset instructions...');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending reset link...';
    }

    try {
      const result = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email })
      });

      setFormMessage(
        message,
        result.message || 'If an account with that email exists, password reset instructions have been sent.',
        'success'
      );
      forgotPasswordForm.reset();
    } catch (error) {
      setFormMessage(message, error.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
      }
    }
  });
}

// RESET PASSWORD
if (resetPasswordForm) {
  const tokenInput = resetPasswordForm.querySelector('#reset-token');
  const urlToken = new URLSearchParams(location.search).get('token');
  if (tokenInput && urlToken) {
    tokenInput.value = urlToken;
  }

  resetPasswordForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const message = document.querySelector('#message');
    const submitBtn = resetPasswordForm.querySelector('button[type="submit"]');
    const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    const form = new FormData(resetPasswordForm);
    const token = String(form.get('token') || '').trim();
    const newPassword = String(form.get('newPassword') || '');
    const confirmPassword = String(form.get('confirmPassword') || '');

    if (!token) {
      setFormMessage(message, 'Reset token is required.', 'error');
      return;
    }

    const strengthError = validateStrongPassword(newPassword);
    if (strengthError) {
      setFormMessage(message, strengthError, 'error');
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormMessage(message, 'New passwords do not match.', 'error');
      return;
    }

    setFormMessage(message, 'Updating your password...');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Updating password...';
    }

    try {
      const result = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token,
          newPassword,
          confirmPassword
        })
      });

      setFormMessage(
        message,
        result.message || 'Password has been reset successfully. You can now sign in.',
        'success'
      );
      resetPasswordForm.reset();
    } catch (error) {
      setFormMessage(message, error.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
      }
    }
  });
}
