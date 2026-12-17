/* ==========================================================================
   ParkEase — Demonstration Authentication, Validation & User Profile
   NOTE: Mock frontend auth only. Never stores plaintext passwords.
   ========================================================================== */

(function (global) {
  'use strict';

  function initPasswordToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-toggle-password');
        const input = document.getElementById(targetId);
        if (!input) return;
        const isPwd = input.type === 'password';
        input.type = isPwd ? 'text' : 'password';
        btn.setAttribute('aria-label', isPwd ? 'Hide password' : 'Show password');
      });
    });
  }

  function setError(input, errId, msg) {
    const errEl = document.getElementById(errId);
    if (msg) {
      input.classList.add('is-invalid');
      if (errEl) errEl.textContent = msg;
      return false;
    }
    input.classList.remove('is-invalid');
    if (errEl) errEl.textContent = '';
    return true;
  }

  function initLoginForm() {
    const form = document.getElementById('login-form');
    if (!form) return;

    const idInput = document.getElementById('login-identifier');
    const pwdInput = document.getElementById('login-password');
    const submitBtn = document.getElementById('login-submit-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let valid = true;

      const idVal = idInput.value.trim();
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(idVal);
      const isPhone = /^[+\d\s\-()]{7,18}$/.test(idVal);
      if (!idVal || (!isEmail && !isPhone)) {
        valid = setError(idInput, 'err-login-identifier', 'Enter a valid email address or phone number.') && valid;
      } else {
        setError(idInput, 'err-login-identifier', '');
      }

      if (!pwdInput.value || pwdInput.value.length < 6) {
        valid = setError(pwdInput, 'err-login-password', 'Password must be at least 6 characters.') && valid;
      } else {
        setError(pwdInput, 'err-login-password', '');
      }

      if (!valid) return;

      submitBtn.disabled = true;
      const prev = submitBtn.innerHTML;
      submitBtn.innerHTML = '<span class="spinner"></span> Signing In...';

      try {
        const user = await global.AuthService.login({
          identifier: idVal,
          password: pwdInput.value
        });
        global.ParkEaseUI.renderAuthNavState();
        global.ParkEaseUI.showToast(`Signed in as ${user.fullName}.`, 'success');
        setTimeout(() => {
          window.location.href = 'profile.html';
        }, 650);
      } catch (err) {
        global.ParkEaseUI.showToast(err.message || 'Sign in failed.', 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = prev;
      }
    });
  }

  function initRegisterForm() {
    const form = document.getElementById('register-form');
    if (!form) return;

    const fullName = document.getElementById('reg-fullname');
    const email = document.getElementById('reg-email');
    const phone = document.getElementById('reg-phone');
    const vehicle = document.getElementById('reg-vehicle');
    const password = document.getElementById('reg-password');
    const confirmPassword = document.getElementById('reg-confirm-password');
    const submitBtn = document.getElementById('register-submit-btn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let valid = true;

      if (!fullName.value.trim() || fullName.value.trim().length < 2) {
        valid = setError(fullName, 'err-reg-fullname', 'Please enter your full name.') && valid;
      } else {
        setError(fullName, 'err-reg-fullname', '');
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) {
        valid = setError(email, 'err-reg-email', 'Please enter a valid email address.') && valid;
      } else {
        setError(email, 'err-reg-email', '');
      }

      if (!/^[+\d\s\-()]{7,18}$/.test(phone.value.trim())) {
        valid = setError(phone, 'err-reg-phone', 'Please enter a valid phone number.') && valid;
      } else {
        setError(phone, 'err-reg-phone', '');
      }

      if (!/^[A-Za-z0-9\-\s]{4,14}$/.test(vehicle.value.trim())) {
        valid = setError(vehicle, 'err-reg-vehicle', 'Enter a valid vehicle registration number (4–14 chars).') && valid;
      } else {
        setError(vehicle, 'err-reg-vehicle', '');
      }

      if (!password.value || password.value.length < 8) {
        valid = setError(password, 'err-reg-password', 'Password must be at least 8 characters.') && valid;
      } else {
        setError(password, 'err-reg-password', '');
      }

      if (confirmPassword.value !== password.value || !confirmPassword.value) {
        valid = setError(confirmPassword, 'err-reg-confirm-password', 'Passwords do not match.') && valid;
      } else {
        setError(confirmPassword, 'err-reg-confirm-password', '');
      }

      if (!valid) return;

      submitBtn.disabled = true;
      const prev = submitBtn.innerHTML;
      submitBtn.innerHTML = '<span class="spinner"></span> Creating Account...';

      try {
        const user = await global.AuthService.register({
          fullName: fullName.value.trim(),
          email: email.value.trim(),
          phone: phone.value.trim(),
          vehicleNumber: vehicle.value.trim().toUpperCase(),
          password: password.value
        });
        global.ParkEaseUI.renderAuthNavState();
        if (user.requiresEmailConfirmation) {
          global.ParkEaseUI.showToast(
            'Account created! Please check your email to confirm your address before signing in.',
            'info'
          );
          setTimeout(() => {
            window.location.href = 'login.html';
          }, 1200);
        } else {
          global.ParkEaseUI.showToast(`Account ready for ${user.fullName}. Redirecting...`, 'success');
          setTimeout(() => {
            window.location.href = 'profile.html';
          }, 650);
        }
      } catch (err) {
        global.ParkEaseUI.showToast(err.message || 'Registration failed.', 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = prev;
      }
    });
  }

  async function initProfilePage() {
    const profileRoot = document.getElementById('profile-root');
    if (!profileRoot) return;

    const signedOutView = document.getElementById('profile-signed-out');
    const signedInView = document.getElementById('profile-signed-in');
    const detailsEl = document.getElementById('profile-user-details');
    const vehiclesEl = document.getElementById('profile-vehicles-list');
    const addVehicleForm = document.getElementById('profile-add-vehicle-form');
    const bookingStatsEl = document.getElementById('profile-booking-summary');
    const logoutBtn = document.getElementById('profile-logout-btn');

    const user = await global.AuthService.syncSession();
    if (!user) {
      signedOutView.style.display = 'block';
      signedInView.style.display = 'none';
      return;
    }

    signedOutView.style.display = 'none';
    signedInView.style.display = 'grid';

    detailsEl.innerHTML = `
      <div class="slot-detail-row"><span>User ID</span><span>${global.ParkEaseUI.escapeHtml(user.user_id || user.id)}</span></div>
      <div class="slot-detail-row"><span>Full Name</span><span>${global.ParkEaseUI.escapeHtml(user.full_name || user.fullName)}</span></div>
      <div class="slot-detail-row"><span>Email</span><span>${global.ParkEaseUI.escapeHtml(user.email)}</span></div>
      <div class="slot-detail-row"><span>Phone</span><span>${global.ParkEaseUI.escapeHtml(user.phone || 'Not provided')}</span></div>
      <div class="slot-detail-row"><span>Account Mode</span><span>Supabase Authenticated Driver</span></div>
    `;

    function renderVehicles() {
      const list = global.AuthService.getUserVehicles(user.user_id || user.id);
      if (!list.length) {
        vehiclesEl.innerHTML = '<p style="font-size:0.88rem;color:var(--slate-500);">No vehicles saved yet.</p>';
        return;
      }
      vehiclesEl.innerHTML = list
        .map(
          (v) => `
          <div class="slot-detail-row">
            <span>${global.ParkEaseUI.escapeHtml(v.label || v.vehicle_type)} (${global.ParkEaseUI.escapeHtml(v.vehicle_type)})</span>
            <span>${global.ParkEaseUI.escapeHtml(v.registration_number)}</span>
          </div>
        `
        )
        .join('');
    }

    renderVehicles();

    try {
      const bookings = await global.BookingService.getAllUserBookings();
      const activeCount = bookings.filter((b) => (b.booking_status || b.status) !== 'Cancelled').length;
      if (bookingStatsEl) {
        bookingStatsEl.innerHTML = `
          <div class="slot-detail-row"><span>Total Reservations (Supabase)</span><span>${bookings.length}</span></div>
          <div class="slot-detail-row"><span>Active Reservations</span><span style="color:var(--green-700);">${activeCount}</span></div>
        `;
      }
    } catch (err) {
      if (bookingStatsEl) {
        bookingStatsEl.innerHTML = `<p style="font-size:0.86rem;color:var(--red-700);">${global.ParkEaseUI.escapeHtml(err.message)}</p>`;
      }
    }

    if (addVehicleForm) {
      addVehicleForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const plateInput = document.getElementById('profile-plate');
        const typeSelect = document.getElementById('profile-vehicle-type');
        const labelInput = document.getElementById('profile-vehicle-label');
        const plate = plateInput.value.trim();

        if (!/^[A-Za-z0-9\-\s]{4,14}$/.test(plate)) {
          setError(plateInput, 'err-profile-plate', 'Enter a valid registration number (4–14 chars).');
          return;
        }
        setError(plateInput, 'err-profile-plate', '');

        try {
          await global.AuthService.addUserVehicle({
            registration_number: plate,
            vehicle_type: typeSelect.value,
            label: labelInput.value.trim()
          });
          plateInput.value = '';
          labelInput.value = '';
          renderVehicles();
          global.ParkEaseUI.showToast(`Vehicle ${plate.toUpperCase()} saved to your account.`, 'success');
        } catch (err) {
          global.ParkEaseUI.showToast(err.message, 'warning');
        }
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await global.AuthService.logout();
        global.ParkEaseUI.renderAuthNavState();
        global.ParkEaseUI.showToast('Signed out of your account.', 'info');
        setTimeout(() => {
          window.location.reload();
        }, 400);
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    initPasswordToggles();
    initLoginForm();
    initRegisterForm();
    initProfilePage();
  });
})(window);
