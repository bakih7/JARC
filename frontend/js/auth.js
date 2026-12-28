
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

      const result = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: form.get('email'),
          password: form.get('password')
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

      const result = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: form.get('full_name'),
          email: form.get('email'),
          password: form.get('password'),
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

// FORGOT PASSWORD
if (forgotPasswordForm) {
  forgotPasswordForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const message = document.querySelector('#message');
    const resetLinkBox = document.querySelector('#reset-link-box');
    message.textContent = 'Generating reset instructions...';
    if (resetLinkBox) {
      resetLinkBox.hidden = true;
      resetLinkBox.innerHTML = '';
    }

    try {
      const form = new FormData(forgotPasswordForm);
      const result = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          email: form.get('email')
        })
      });

      message.textContent = result.message || 'Check your email for reset instructions.';

      if (result.reset_token && resetLinkBox) {
        const link = document.createElement('a');
        link.href = `reset-password.html?token=${encodeURIComponent(result.reset_token)}`;
        link.textContent = 'Continue to reset password →';
        resetLinkBox.appendChild(link);
        resetLinkBox.hidden = false;
      }
    } catch (error) {
      message.textContent = error.message;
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
    const form = new FormData(resetPasswordForm);
    const token = String(form.get('token') || '').trim();
    const newPassword = String(form.get('new_password') || '');
    const confirmPassword = String(form.get('confirm_password') || '');

    if (newPassword !== confirmPassword) {
      message.textContent = 'New passwords do not match.';
      return;
    }

    message.textContent = 'Updating your password...';

    try {
      const result = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token,
          new_password: newPassword
        })
      });

      message.textContent = result.message || 'Password reset successfully. You can now sign in.';
      resetPasswordForm.reset();
    } catch (error) {
      message.textContent = error.message;
    }
  });
}
