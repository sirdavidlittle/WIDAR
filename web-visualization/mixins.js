// ETA pluggins w/ closures
// injected into render engine, callable from global ETA context

const RelativeTimeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const AbsoluteTimeFormatter =  new Intl.DateTimeFormat("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
})


const mixins = {
    // XML returns

    navLinks(links, isadmin) {
      const linkarr = new Array(links.length)
      for (const link of links) {
        let ico = undefined
        let auth = undefined

        if (link.length > 2) {
          ico = link[2]?.ico
          auth = link[2]?.auth
        }

        if (auth == undefined || isadmin == auth) {
          linkarr.push(`<a href="${link[0]}">${link[1]}${ico ? `<span class="akar-icon ${ico}"> </span>` : ' '}</a>`)
        }
      }

      return linkarr.join('')
    },

    previewBackground(id) {
        return `style="background-image:url(/scan/${id}/preview.png);"`
    },

    // String returns

    timeAbsolute(dateMS) {
        return AbsoluteTimeFormatter.format(dateMS)
    },

    timeRelative(dateMS) {
        const now = Date.now()
        const daysAgo = Math.floor((dateMS - now) / 86400000)
        return RelativeTimeFormatter.format(daysAgo, 'day')
    }
}

module.exports = mixins
