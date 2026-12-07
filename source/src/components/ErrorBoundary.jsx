import React from "react";

const COPY = {
  English: {
    title: "Something went wrong",
    description: "An unexpected error occurred. Your saved data has not been deliberately changed. You can try reloading the app or return to the home page.",
    retry: "Reload app",
    home: "Go to home",
  },
  Spanish: {
    title: "Ha ocurrido un problema",
    description: "Se ha producido un error inesperado. Tus datos guardados no se han modificado deliberadamente. Puedes recargar la aplicación o volver al inicio.",
    retry: "Recargar aplicación",
    home: "Ir al inicio",
  },
  French: {
    title: "Un problème est survenu",
    description: "Une erreur inattendue s’est produite. Vos données enregistrées n’ont pas été volontairement modifiées. Rechargez l’application ou revenez à l’accueil.",
    retry: "Recharger l’application",
    home: "Accueil",
  },
  German: {
    title: "Ein Fehler ist aufgetreten",
    description: "Ein unerwarteter Fehler ist aufgetreten. Deine gespeicherten Daten wurden nicht absichtlich geändert. Lade die App neu oder kehre zur Startseite zurück.",
    retry: "App neu laden",
    home: "Zur Startseite",
  },
  Italian: {
    title: "Si è verificato un problema",
    description: "Si è verificato un errore imprevisto. I dati salvati non sono stati modificati intenzionalmente. Ricarica l’app o torna alla pagina iniziale.",
    retry: "Ricarica l’app",
    home: "Vai alla home",
  },
  Portuguese: {
    title: "Ocorreu um problema",
    description: "Ocorreu um erro inesperado. Os teus dados guardados não foram alterados deliberadamente. Recarrega a aplicação ou regressa ao início.",
    retry: "Recarregar aplicação",
    home: "Ir para o início",
  },
  Japanese: {
    title: "問題が発生しました",
    description: "予期しないエラーが発生しました。保存済みデータを意図的に変更したわけではありません。アプリを再読み込みするか、ホームに戻ってください。",
    retry: "アプリを再読み込み",
    home: "ホームに戻る",
  },
  Mandarin: {
    title: "发生了问题",
    description: "发生了意外错误。我们没有主动修改你保存的数据。你可以重新加载应用或返回首页。",
    retry: "重新加载应用",
    home: "返回首页",
  },
};

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("App error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let language = "English";
      try {
        language = window.localStorage.getItem("elsewhere_language") || "English";
      } catch {
        // Storage can be unavailable in private browsing; keep the English fallback.
      }
      const copy = COPY[language] || COPY.English;
      const homePath = `${window.location.pathname.startsWith("/Elsewhere") ? "/Elsewhere" : ""}/`;
      return (
        <div className="min-h-screen flex items-center justify-center bg-background px-6">
          <div className="max-w-md text-center space-y-4">
            <h1 className="font-display text-2xl font-medium">{copy.title}</h1>
            <p className="text-muted-foreground text-sm leading-relaxed">{copy.description}</p>
            <div className="flex flex-col sm:flex-row justify-center gap-3">
              <button
                onClick={() => window.location.reload()}
                className="px-6 py-3 rounded-full bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition"
              >
                {copy.retry}
              </button>
              <button
                onClick={() => { window.location.href = homePath; }}
                className="px-6 py-3 rounded-full border border-border text-sm font-medium hover:bg-secondary/30 transition"
              >
                {copy.home}
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
