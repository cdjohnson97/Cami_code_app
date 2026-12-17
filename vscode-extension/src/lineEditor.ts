// La ligne de commande du terminal « KyaCode Git » : VS Code envoie les touches, on tient le texte, le curseur et l'historique.
// Pur (aucun import de VS Code), testé par tests/unit/vscodeMissions.test.ts.

const MAX = 400;
const KEYS = /\x1b\[[0-9;]*[A-Za-z~]|\x1bO[A-Z]|\x1b[\s\S]?|[\s\S]/gu;

export type Typed = { line: string } | { clear: true };

export class LineEditor {
  text = "";
  private at = 0;
  private back = 0;
  /** Ligne de l'écran où se trouve le curseur, comptée depuis l'invite (une longue commande passe à la ligne). */
  private row = 0;
  history: string[] = [];
  cols = 80;

  /** `write` affiche ; `prompt` donne l'invite (et sa largeur sans les couleurs) ; `complete` répond à la touche Tab. */
  constructor(private write: (s: string) => void, private prompt: () => { text: string; width: number }, private complete: (text: string) => string) {}

  /** Nouvelle invite, sur une ligne neuve. */
  fresh() {
    this.text = "";
    this.at = this.back = this.row = 0;
    this.draw();
  }

  /** Efface l'invite de l'écran, pour afficher autre chose au-dessus ; `draw` la remet, avec ce qui était tapé. */
  hide() {
    this.write(`${this.row ? `\x1b[${this.row}A` : ""}\r\x1b[J`);
    this.row = 0;
  }

  draw() {
    this.hide();
    const p = this.prompt();
    const rowOf = (n: number) => Math.floor((p.width + n) / this.cols);
    const end = p.width + this.text.length;
    this.write(p.text + this.text + (end % this.cols ? "" : "\r\n"));
    const up = rowOf(this.text.length) - rowOf(this.at);
    const col = (p.width + this.at) % this.cols;
    if (this.at < this.text.length) this.write(`${up ? `\x1b[${up}A` : ""}\r${col ? `\x1b[${col}C` : ""}`);
    this.row = rowOf(this.at);
  }

  /** Pose une commande dans la ligne, le curseur entre les guillemets s'ils sont vides. */
  set(text: string) {
    this.text = text.slice(0, MAX);
    this.at = this.text.endsWith('""') ? this.text.length - 1 : this.text.length;
    this.draw();
  }

  /** Les touches reçues (une frappe, ou tout un texte collé) ; `run` est appelé pour chaque ligne validée. */
  type(data: string, run: (t: Typed) => void) {
    for (const [key] of data.replace(/\r\n/g, "\r").matchAll(KEYS)) {
      const { text, at } = this;
      const move = (n: number) => {
        this.at = Math.max(0, Math.min(this.text.length, n));
        this.draw();
      };
      const put = (next: string, to: number) => {
        this.text = next.slice(0, MAX);
        move(to);
      };
      if (key === "\r" || key === "\n") {
        move(text.length);
        this.write("\r\n");
        this.row = 0;
        const line = text.trim();
        if (line && this.history.at(-1) !== line) this.history.push(line);
        this.text = "";
        this.at = this.back = 0;
        run({ line });
      } else if (key === "\x7f" || key === "\b") at && put(text.slice(0, at - 1) + text.slice(at), at - 1);
      else if (key === "\x1b[3~") put(text.slice(0, at) + text.slice(at + 1), at);
      else if (key === "\x1b[D") move(at - 1);
      else if (key === "\x1b[C") move(at + 1);
      else if (["\x1b[H", "\x1bOH", "\x1b[1~", "\x01"].includes(key)) move(0);
      else if (["\x1b[F", "\x1bOF", "\x1b[4~", "\x05"].includes(key)) move(text.length);
      else if (key === "\x1b[A" || key === "\x1b[B") {
        this.back = Math.max(0, Math.min(this.history.length, this.back + (key === "\x1b[A" ? 1 : -1)));
        const old = this.back ? this.history[this.history.length - this.back] : "";
        put(old, old.length);
      } else if (key === "\t") {
        if (text.trim() && at === text.length) {
          const full = this.complete(text);
          put(full, full.length);
        }
      } else if (key === "\x15") put(text.slice(at), 0);
      else if (key === "\x03") {
        move(text.length);
        this.write("^C\r\n");
        this.row = 0;
        this.fresh();
      } else if (key === "\x0c") run({ clear: true });
      else if (key >= " " && !key.startsWith("\x1b")) put(text.slice(0, at) + key + text.slice(at), at + key.length);
    }
  }
}
