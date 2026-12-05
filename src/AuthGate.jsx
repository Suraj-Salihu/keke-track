import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { ShieldCheck, LockKeyhole } from "lucide-react";

export default function AuthGate({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message);
      setSession(data?.session ?? null);
      if (!data?.session) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        if (active) {
          setSession(newSession);

          if (newSession) {
            setLoading(true);
          } else {
            setProfile(null);
            setLoading(false);
          }
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      if (!session?.user) {
        setProfile(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      const { data, error } = await supabase
        .from("profiles")
        .select("user_id, full_name, role")
        .eq("user_id", session.user.id)
        .single();

      if (!active) return;

      if (error || !data) {
        setProfile(null);
        setError(`Profile error: ${error?.message || "No profile returned"} (code: ${error?.code || "unknown"})`);
      } else {
        setProfile(data);
      }

      setLoading(false);
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, [session]);

  async function handleLogin(event) {
    event.preventDefault();
    setBusy(true);
    setError("");

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) setError(error.message);
    setBusy(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
  }

  if (loading) {
    return (
      <div style={styles.center}>
        <div style={styles.card}>Loading Keke Track...</div>
      </div>
    );
  }

  if (session && profile) {
    return children({ profile, onSignOut: handleLogout });
  }

  return (
    <div style={styles.center}>
      <form onSubmit={handleLogin} style={styles.card}>
        <div style={styles.logo}>
          <ShieldCheck size={30} />
        </div>

        <h1 style={styles.heading}>KEKE TRACK</h1>
        <p style={styles.subtitle}>Sign in to your account</p>

        {error && <div style={styles.error}>{error}</div>}

        <label style={styles.label}>Email address</label>
        <input
          style={styles.input}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter your email"
          autoComplete="username"
          required
        />

        <label style={styles.label}>Password</label>
        <input
          style={styles.input}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          autoComplete="current-password"
          required
        />

        <button style={styles.button} type="submit" disabled={busy}>
          <LockKeyhole size={17} />
          {busy ? "Signing in..." : "Sign in"}
        </button>

        <p style={styles.footer}>Secure financial management for your Keke.</p>
      </form>
    </div>
  );
}

const styles = {
  center: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    padding: "20px",
    background: "#f3f6fa",
    fontFamily: "Arial, sans-serif",
  },
  card: {
    width: "100%",
    maxWidth: "390px",
    padding: "30px",
    background: "#ffffff",
    borderRadius: "16px",
    boxShadow: "0 12px 40px rgba(15, 23, 42, 0.08)",
    boxSizing: "border-box",
  },
  logo: {
    width: "54px",
    height: "54px",
    borderRadius: "14px",
    background: "#e0f2fe",
    color: "#0284c7",
    display: "grid",
    placeItems: "center",
    marginBottom: "18px",
  },
  heading: {
    margin: "0",
    color: "#0f172a",
    fontSize: "24px",
    letterSpacing: "1px",
  },
  subtitle: {
    color: "#64748b",
    marginBottom: "25px",
  },
  label: {
    display: "block",
    margin: "15px 0 7px",
    color: "#334155",
    fontSize: "14px",
    fontWeight: "600",
  },
  input: {
    width: "100%",
    padding: "13px",
    border: "1px solid #cbd5e1",
    borderRadius: "9px",
    fontSize: "15px",
    boxSizing: "border-box",
    outlineColor: "#0284c7",
  },
  button: {
    width: "100%",
    padding: "14px",
    marginTop: "22px",
    border: "none",
    borderRadius: "9px",
    background: "#0284c7",
    color: "#ffffff",
    fontSize: "15px",
    fontWeight: "600",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "9px",
    cursor: "pointer",
  },
  error: {
    padding: "11px",
    background: "#fee2e2",
    color: "#b91c1c",
    borderRadius: "8px",
    fontSize: "13px",
    lineHeight: "1.5",
  },
  footer: {
    marginTop: "22px",
    textAlign: "center",
    color: "#94a3b8",
    fontSize: "12px",
  },
};
