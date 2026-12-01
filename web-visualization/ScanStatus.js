class ScanException extends Error {
    constructor(cause, message) {
        super(message);
        this.cause = cause;
    }

    static HTMLList(...list) {
        return `<ul class="error-list">${(list.map(l => `<li>${l}</li>`)).join('\n')}</ul>`
    }

    get html() {
        return `<div class="failure status-banner"><b class="error-cause">${this.cause}</b>${this.message}</div>`
    }

    static ReasonMissingFiles({missingTotal, expectedTotal, foundFiles, missingFiles}) {
        return new ScanException(`Missing critical files (${missingTotal}/${expectedTotal})`, `<p>You Provided${ScanException.HTMLList(...foundFiles)}<p><p>Still Missing${ScanException.HTMLList(...missingFiles)}</p>`)
    }

    static ReasonNoFiles(requiredFiles) {

        throw new ScanException('no scan-related files found',`<p>Expected${ScanException.HTMLList(...requiredFiles)}</p>`)
    }

    static ReasonBadArchive() {
        return new ScanException('Uploaded zip is malformed', 'try a different archiver (<a href="https://www.7-zip.org">www.7-zip.org</a>)')
    }

}

function ScanSuccessMessage(id) {
    return `<div class="success status-banner">Sucessfully created scan #${id}<br><a href="/scan/${id}/#new">Check It Out!</a></div>`
}


module.exports = {ScanException, ScanSuccessMessage};