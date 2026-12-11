"""Render brief help-center answers and make each answer searchable."""

from html import escape


FAQ_PATH = "/faq"
FAQ_DESCRIPTION = "Find listening links, pitch a collaboration, or ask to use a song."
QUESTIONS = (
    {
        "id": "listen-to-the-music",
        "category": "Music",
        "question": "Where can I listen to your music?",
        "answer": (
            "You can listen to most of my songs on [Spotify](https://open.spotify.com/artist/1zA0bZhQMFDwZSfKV5O6Oz), "
            "[Apple Music](https://music.apple.com/us/artist/broadway-pixels/1247560054), "
            "[SoundCloud](https://soundcloud.com/broadwaypixels), "
            "[Amazon Music](https://music.amazon.com/artists/B071GM3WXT/broadway-pixels), "
            "and [YouTube](https://www.youtube.com/@BroadwayPixels)."
        ),
        "topics": ("listen", "streaming services", "platforms", "releases"),
    },
    {
        "id": "music-collaboration",
        "category": "Music",
        "question": "How can I pitch a collaboration?",
        "answer": "If you’re looking for production on a track, [send me a demo](/contact?category=Music&topic=Collaboration). For other collaborations, tell me what you have in mind and share a link to your work.",
    },
    {
        "id": "music-copyright",
        "category": "Music",
        "question": "Who do I contact about copyright?",
        "answer": "If you’d like to use one of our songs, feel free to [request permission](/contact?category=Music&topic=Copyright). You can also [report a rights issue](/contact?category=Music&topic=Copyright) if you have a concern about a recording.",
    },
    {
        "id": "music-and-ai",
        "category": "Music",
        "topics": ('AI-generated music', 'artificial intelligence'),
        "question": "Do you use AI to make your music?",
        "answer": "No. I write, arrange, and produce each track myself.",
    },
    {
        "id": "ai-in-projects",
        "category": "Studio",
        "topics": ('artificial intelligence',),
        "question": "How do you use AI?",
        "answer": "I use AI for some app features and to make visuals for videos.",
    },
    {
        "id": "follow-projects",
        "category": "Studio",
        "topics": ('project updates',),
        "question": "Where can I follow your projects?",
        "answer": "You can check out [my latest projects](https://broadwaypixels.com/projects).",
    },

)


def build_faq(out, shell, index, inline):
    entries = []
    for item in QUESTIONS:
        question, answer, anchor = item["question"], item["answer"], item["id"]
        index.append({"title": question, "group": "Music", "category": item["category"],
                      "url": FAQ_PATH + "#" + anchor, "text": answer, "topics": item.get("topics", ())})
        entries.append(
            f'<details class="faq-entry" id="{escape(anchor, quote=True)}"><summary>{escape(question)}</summary>'
            f'<p>{inline(answer)}</p></details>'
        )
    content = (
        '<main id="main"><div class="wrap guide">'
        '<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Help Center</a> /</nav>'
        '<header class="guide-head"><h1>Music</h1></header>'
        '<div class="directory faq-list">' + ''.join(entries) + '</div></div></main>'
    )
    (out / "faq.html").write_text(shell("Music", FAQ_PATH, content, FAQ_DESCRIPTION), encoding="utf-8")
