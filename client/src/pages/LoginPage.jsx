import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Hash, LockKeyhole, Mail, UserRound, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import GoogleSignInButton from '../components/GoogleSignInButton.jsx';

function messageFromError(error) {
  return error.response?.data?.error || 'We could not sign you in. Check your connection and try again.';
}

export default function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleCredential, setGoogleCredential] = useState('');
  const [googleFullName, setGoogleFullName] = useState('');
  const [googleRollNumber, setGoogleRollNumber] = useState('');
  const [googleFieldErrors, setGoogleFieldErrors] = useState({});

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');
    setSubmitting(true);
    try {
      await login({ email, password });
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSuccess(credential) {
    setErrorMessage('');
    setStatusNotice('');
    setGoogleSubmitting(true);
    try {
      const result = await loginWithGoogle({ credential });
      if (result.needsEnrollment) {
        setGoogleCredential(credential);
        setGoogleFullName(result.profile?.fullName || '');
        setGoogleRollNumber('');
        setGoogleFieldErrors({});
        return;
      }
      if (result.approvalRequired) {
        setGoogleCredential('');
        setStatusNotice('Your registration is waiting for administrator approval. You can sign in with Google once it has been approved.');
        return;
      }
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (error) {
      setErrorMessage(messageFromError(error));
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleGoogleEnrollment(event) {
    event.preventDefault();
    const errors = {};
    if (googleFullName.trim().length < 2 || googleFullName.trim().length > 80) {
      errors.fullName = 'Enter a name between 2 and 80 characters.';
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9./_-]{1,39}$/.test(googleRollNumber.trim())) {
      errors.rollNumber = 'Enter your 2–40 character roll number.';
    }
    setGoogleFieldErrors(errors);
    setErrorMessage('');
    if (Object.keys(errors).length) return;

    setGoogleSubmitting(true);
    try {
      const result = await loginWithGoogle({
        credential: googleCredential,
        fullName: googleFullName.trim(),
        rollNumber: googleRollNumber.trim(),
      });
      if (result.approvalRequired) {
        setGoogleCredential('');
        setStatusNotice('Your registration is waiting for administrator approval. You can sign in with Google once it has been approved.');
        return;
      }
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true });
    } catch (error) {
      const response = error.response?.data;
      if (response?.fields) setGoogleFieldErrors(response.fields);
      setErrorMessage(messageFromError(error));
    } finally {
      setGoogleSubmitting(false);
    }
  }

  function cancelGoogleEnrollment() {
    setGoogleCredential('');
    setGoogleFieldErrors({});
    setGoogleRollNumber('');
    setErrorMessage('');
  }

  return (
    <div className="auth-form-wrap">
      <div className="auth-form-heading">
        <span className="auth-form-eyebrow">WELCOME BACK</span>
        <h2>Sign in to your class space.</h2>
        <p>Pick up where your IT-C community left off.</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        {location.state?.registrationPending && <div className="auth-form-notice" role="status">Your registration is waiting for administrator approval. You can sign in once it has been approved.</div>}
        {statusNotice && <div className="auth-form-notice" role="status">{statusNotice}</div>}
        {errorMessage && <div className="auth-form-error" role="alert">{errorMessage}</div>}
        <label className="auth-field">
          <span>College email</span>
          <span className="auth-input-wrap"><Mail size={16} /><input autoComplete="username" autoFocus onChange={(event) => setEmail(event.target.value)} placeholder="you@college.edu" required type="email" value={email} /></span>
        </label>
        <label className="auth-field">
          <span>Password</span>
          <span className="auth-input-wrap"><LockKeyhole size={16} /><input autoComplete="current-password" minLength={1} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required type={showPassword ? 'text' : 'password'} value={password} /><button aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)} type="button">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
        </label>
        <button className="auth-submit" disabled={submitting} type="submit">{submitting ? 'Signing in…' : 'Sign in'}<ArrowRight size={16} /></button>
      </form>
      <div className="auth-divider"><span>or</span></div>
      {!googleCredential ? (
        <div className={googleSubmitting ? 'google-signin-pending' : ''}>
          <GoogleSignInButton onError={() => setErrorMessage('Google sign-in was cancelled or could not be completed.')} onSuccess={handleGoogleSuccess} />
          {googleSubmitting && <span className="google-signin-status" role="status">Checking your Google account…</span>}
        </div>
      ) : (
        <section className="google-enrollment-panel">
          <div className="google-enrollment-heading">
            <span className="google-enrollment-icon"><UserRound size={17} /></span>
            <div><strong>Finish joining IT-C Crew</strong><p>Confirm your name and enter your class roll number.</p></div>
            <button aria-label="Cancel Google enrollment" className="google-enrollment-close" onClick={cancelGoogleEnrollment} type="button"><X size={15} /></button>
          </div>
          <form className="google-enrollment-form" noValidate onSubmit={handleGoogleEnrollment}>
            <label className={`auth-field${googleFieldErrors.fullName ? ' has-error' : ''}`}>
              <span>Full name</span>
              <span className="auth-input-wrap"><UserRound size={16} /><input autoComplete="name" maxLength={80} onChange={(event) => { setGoogleFullName(event.target.value); setGoogleFieldErrors((current) => ({ ...current, fullName: '' })); }} required value={googleFullName} /></span>
              {googleFieldErrors.fullName && <small>{googleFieldErrors.fullName}</small>}
            </label>
            <label className={`auth-field${googleFieldErrors.rollNumber ? ' has-error' : ''}`}>
              <span>Roll number</span>
              <span className="auth-input-wrap"><Hash size={16} /><input autoComplete="off" maxLength={40} onChange={(event) => { setGoogleRollNumber(event.target.value); setGoogleFieldErrors((current) => ({ ...current, rollNumber: '' })); }} placeholder="e.g. 24IT042" required value={googleRollNumber} /></span>
              {googleFieldErrors.rollNumber && <small>{googleFieldErrors.rollNumber}</small>}
            </label>
            <button className="auth-submit" disabled={googleSubmitting} type="submit">{googleSubmitting ? 'Creating your account…' : 'Create account with Google'}<ArrowRight size={16} /></button>
          </form>
        </section>
      )}
      <p className="auth-switch">New to IT-C Crew? <Link to="/register">Create your account</Link></p>
      <div className="auth-security-note"><LockKeyhole size={13} /><span>Your session is protected with secure, httpOnly authentication.</span></div>
    </div>
  );
}
