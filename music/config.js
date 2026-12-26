// Settings for the NABI Music House.
window.NABI_MUSIC = {
  // Private checkout service, for example "https://…run.app/music". While blank, checkout stays closed
  // and beat inquiries open the visitor's email app.
  api: "",
  email: "info@thenabiglobal.com",
  radio: {
    // Direct https audio stream (Icecast, AzuraCast, Shoutcast). While blank, the player says it is not on the air.
    stream: "",
    // Optional AzuraCast-style "now playing" address.
    nowPlaying: "",
    // Real programs only, for example { day: "Friday", time: "8:00 PM Eastern", show: "Beat Premieres" }
    schedule: []
  }
};
