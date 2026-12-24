import { GoogleLogin } from '@react-oauth/google';

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

export default function GoogleSignInButton({ onError, onSuccess }) {
  if (!clientId) {
    return (
      <div className="google-signin-unavailable">
        <button className="google-signin-fallback" disabled type="button">
          <span aria-hidden="true">G</span>
          Continue with Google
        </button>
        <p>Set the same Google client ID in <code>client/.env</code> and <code>server/.env</code> to enable sign-in.</p>
      </div>
    );
  }

  return (
    <div className="google-signin-button">
      <GoogleLogin
        onError={onError}
        onSuccess={(response) => {
          if (!response.credential) {
            onError();
            return;
          }
          onSuccess(response.credential);
        }}
        shape="rectangular"
        size="large"
        text="continue_with"
        theme="outline"
        useOneTap={false}
        width={320}
      />
    </div>
  );
}
