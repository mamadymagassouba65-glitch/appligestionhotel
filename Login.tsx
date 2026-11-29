import { FormEvent, useState } from "react";
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from "firebase/auth";
import { auth } from "../lib/firebase";

export default function Login() {
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [err, setErr] = useState(""); const [signup, setSignup] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr("");
    try { await (signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, email, pw); }
    catch (x: any) { setErr(x.code === "auth/invalid-credential" ? "Identifiants invalides." : x.message); }
  }
  return (
    <form className="card login" onSubmit={submit}>
      <h1>{signup ? "Créer un compte propriétaire" : "Connexion HMS"}</h1>
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label><br />
      <label>Mot de passe<input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} autoComplete={signup ? "new-password" : "current-password"} /></label><br />
      {err && <p className="err">{err}</p>}
      <button className="btn">{signup ? "Créer" : "Se connecter"}</button>{" "}
      <button type="button" className="btn sm" onClick={() => setSignup(!signup)}>{signup ? "J'ai déjà un compte" : "Première installation ?"}</button>
    </form>
  );
}
