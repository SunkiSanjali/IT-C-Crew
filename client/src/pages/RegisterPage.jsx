import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Hash, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

function validateForm(form) {
  const errors = {};
  if (form.fullName.trim().length < 2 || form.fullName.trim().length > 80) {
    errors.fullName = 'Enter a name between 2 and 80 characters.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Enter a valid college email address.';
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9./_-]{1,39}$/.test(form.rollNumber.trim())) {
    errors.rollNumber = 'Enter your 2–40 character roll number.';
  }
  if (form.password.length < 12 || new TextEncoder().encode(form.password).length > 72) {
    errors.password = 'Use at least 12 characters (maximum 72 UTF-8 bytes).';
  }
  if (form.confirmPassword !== form.password) errors.confirmPassword = 'Passwords do not match.';
  return errors;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: '', email: '', rollNumber: '', password: '', confirmPassword: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: '' }));
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = validateForm(form);
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    try {
      const result = await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        rollNumber: form.rollNumber.trim(),
        password: form.password,
      });
      navigate(result.approvalRequired ? '/login' : '/dashboard', {
        replace: true,
        state: result.approvalRequired ? { registrationPending: true } : undefined,
      });
    } catch (error) {
      const response = error.response?.data;
      if (response?.fields) setFieldErrors(response.fields);
      setFormError(response?.error || 'We could not create your account. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-form-wrap register-form-wrap">
      <div className="auth-form-heading">
        <span className="auth-form-eyebrow">JOIN YOUR CLASS</span>
        <h2>Make this space yours.</h2>
        <p>Create your IT-C Crew account to get started.</p>
      </div>
      <form className="auth-form register-form" noValidate onSubmit={handleSubmit}>
        {formError && <div className="auth-form-error" role="alert">{formError}</div>}
        <label className={`auth-field${fieldErrors.fullName ? ' has-error' : ''}`}>
          <span>Full name</span>
          <span className="auth-input-wrap"><UserRound size={16} /><input autoComplete="name" name="fullName" onChange={updateField} placeholder="e.g. Ananya Kulkarni" required value={form.fullName} /></span>
          {fieldErrors.fullName && <small>{fieldErrors.fullName}</small>}
        </label>
        <label className={`auth-field${fieldErrors.email ? ' has-error' : ''}`}>
          <span>College email</span>
          <span className="auth-input-wrap"><Mail size={16} /><input autoComplete="email" name="email" onChange={updateField} placeholder="you@college.edu" required type="email" value={form.email} /></span>
          {fieldErrors.email && <small>{fieldErrors.email}</small>}
        </label>
        <label className={`auth-field${fieldErrors.rollNumber ? ' has-error' : ''}`}>
          <span>Roll number</span>
          <span className="auth-input-wrap"><Hash size={16} /><input autoComplete="off" name="rollNumber" onChange={updateField} placeholder="e.g. 24IT042" required value={form.rollNumber} /></span>
          {fieldErrors.rollNumber && <small>{fieldErrors.rollNumber}</small>}
        </label>
        <label className={`auth-field${fieldErrors.password ? ' has-error' : ''}`}>
          <span>Password <small className="field-hint">12 characters minimum</small></span>
          <span className="auth-input-wrap"><LockKeyhole size={16} /><input autoComplete="new-password" name="password" onChange={updateField} placeholder="Create a strong password" required type={showPassword ? 'text' : 'password'} value={form.password} /><button aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)} type="button">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
          {fieldErrors.password && <small>{fieldErrors.password}</small>}
        </label>
        <label className={`auth-field${fieldErrors.confirmPassword ? ' has-error' : ''}`}>
          <span>Confirm password</span>
          <span className="auth-input-wrap"><LockKeyhole size={16} /><input autoComplete="new-password" name="confirmPassword" onChange={updateField} placeholder="Enter your password again" required type={showPassword ? 'text' : 'password'} value={form.confirmPassword} /></span>
          {fieldErrors.confirmPassword && <small>{fieldErrors.confirmPassword}</small>}
        </label>
        <p className="student-role-note">New accounts are created with the <strong>Student</strong> role. Admin access is provisioned separately.</p>
        <button className="auth-submit" disabled={submitting} type="submit">{submitting ? 'Creating account…' : 'Create account'}<ArrowRight size={16} /></button>
      </form>
      <p className="auth-switch">Already part of the class? <Link to="/login">Sign in</Link></p>
    </div>
  );
}
