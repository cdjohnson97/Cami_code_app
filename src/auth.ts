import NextAuth, { CredentialsSignin } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { MongoDBAdapter } from "@auth/mongodb-adapter";
import { ObjectId } from "mongodb";
import { getMongoClient, MONGODB_DB, collections } from "@/lib/cloud/mongo";
import { isValidEmail, normalizeEmail, passwordProblem, PASSWORD_MAX } from "@/lib/credentials";
import { comparePassword, hashPassword, makePasswordSalt } from "@/lib/passwordHash";
import { clientIp, rateLimit, refund } from "@/lib/rateLimit";

// Auth.js (next-auth v5). Google lit AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET, Auth.js lit AUTH_SECRET.
// L'adapter stocke les comptes dans MongoDB (`users`, `accounts`) ; les sessions sont des cookies JWT,
// donc vérifier qui est connecté ne coûte aucun aller-retour base de données.
// L'adapter reçoit une fonction plutôt qu'un client : rien ne touche MONGODB_URI tant qu'une requête
// n'en a pas besoin — l'app doit donc pouvoir build et tourner sans rien de configuré.
//
// Deux façons de se connecter :
//   • Google (OAuth) — AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET requis
//   • Email / mot de passe (provider Credentials) — les mots de passe sont hashés (pbkdf2, 100k itérations)
//     dans la collection `users` (champs passwordHash / passwordSalt).

/**
 * Erreur de connexion « attendue ». Auth.js la transmet au client sous la forme
 * `error=CredentialsSignin&code=<code>` ; `/login` affiche le message correspondant
 * (LOGIN_ERROR_MESSAGES dans lib/credentials.ts). Une `Error` ordinaire, elle, serait
 * traitée comme une panne du serveur (`error=Configuration`).
 */
class LoginError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

// Limites par 15 min. Une école entière sort souvent par une seule adresse IP : seuls les essais RATÉS y comptent, et
// les inscriptions ont leur propre limite, assez large pour plusieurs classes. Par email : 10 ratés depuis une même
// adresse, 50 en tout (test de mots de passe réparti), sans qu'un inconnu bloque trop vite le compte de quelqu'un.
const WINDOW_MS = 15 * 60_000;
const MAX_FAILS_PER_IP = 100;
const MAX_FAILS_PER_EMAIL_AND_IP = 10;
const MAX_FAILS_PER_EMAIL = 50;
const MAX_SIGNUPS_PER_IP = 200;

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: MongoDBAdapter(() => getMongoClient(), { databaseName: MONGODB_DB }),
  providers: [
    Google,
    Credentials({
      id: "email",
      name: "Email",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mot de passe", type: "password" },
        action: { label: "Action", type: "hidden" },
      },
      authorize: async (credentials, request) => {
        const email = normalizeEmail(credentials?.email);
        const password = typeof credentials?.password === "string" ? credentials.password : "";
        const action = credentials?.action === "signup" ? "signup" : "signin";
        if (!email || !password) throw new LoginError("credentials");
        if (!isValidEmail(email)) throw new LoginError(action === "signup" ? "invalid_email" : "credentials");
        // Avant tout hachage : un mot de passe démesuré coûterait cher au serveur.
        if (password.length > PASSWORD_MAX) throw new LoginError(action === "signup" ? "weak_password" : "credentials");

        // Chaque essai compte tout de suite (sinon mille essais lancés ensemble passeraient), puis une réussite est reprise.
        const ip = clientIp(request);
        const limits: [string, number][] =
          action === "signup"
            ? [[`signup:ip:${ip}`, MAX_SIGNUPS_PER_IP]]
            : [
                [`login:pair:${ip}:${email}`, MAX_FAILS_PER_EMAIL_AND_IP],
                [`login:ip:${ip}`, MAX_FAILS_PER_IP],
                [`login:email:${email}`, MAX_FAILS_PER_EMAIL],
              ];
        if (!limits.every(([key, max]) => rateLimit(key, max, WINDOW_MS))) throw new LoginError("rate_limited");

        const { users } = collections();
        const user = await users.findOne(
          { email },
          { projection: { _id: 1, name: 1, email: 1, role: 1, passwordHash: 1, passwordSalt: 1 } },
        );

        if (action === "signup") {
          if (passwordProblem(password)) throw new LoginError("weak_password");
          if (user) throw new LoginError("email_taken");
          const salt = makePasswordSalt();
          const inserted = await users.insertOne({
            _id: new ObjectId(),
            email,
            name: email.split("@")[0],
            role: "student",
            passwordHash: await hashPassword(password, salt),
            passwordSalt: salt,
            createdAt: new Date(),
          });
          // Deux inscriptions au même instant avec la même adresse : on n'en laisse pas deux comptes.
          if (await users.findOne({ email, _id: { $ne: inserted.insertedId } }, { projection: { _id: 1 } })) {
            await users.deleteOne({ _id: inserted.insertedId });
            throw new LoginError("email_taken");
          }
          const created = await users.findOne(
            { _id: inserted.insertedId },
            { projection: { _id: 1, name: 1, email: 1, role: 1 } },
          );
          return {
            id: created!._id.toHexString(),
            email: created!.email,
            name: created!.name,
            role: created!.role,
          };
        }

        // signin
        // Même message que l'email soit inconnu ou le mot de passe faux.
        if (!user || !user.passwordHash || !user.passwordSalt) throw new LoginError("credentials");
        if (!(await comparePassword(password, user.passwordHash, user.passwordSalt))) throw new LoginError("credentials");
        for (const [key] of limits) refund(key);
        return {
          id: user._id.toHexString(),
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    session({ session, token }) {
      // token.sub is the MongoDB `users._id` (as a string) — it's what /api/me and /admin key on.
      if (token.sub) session.user.id = token.sub;
      return session;
    },
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.role = (user as { role?: string }).role;
      }
      return token;
    },
  },
});
