# Job application autofill

[Install in Violentmonkey](https://raw.githubusercontent.com/williamseipp/job-application-autofill/main/autofill.user.js)

First phone test: open the install link in Firefox and confirm Install. If Firefox displays source instead, copy the link into Violentmonkey's dashboard → + → Install from URL. Reload an application page after installation.

Version 0.2.0 (local) fills empty first, last and full name inputs with **William Seipp**, including fields added after initial page load. It preserves existing values and user edits. It dispatches input/change events for site validation, and never submits forms. Sites can read filled values immediately. William's name is public in this initial version with his authorization; keep other personal information and credentials outside Git.

On an enabled application page, use Violentmonkey → Edit application links. Enter your HTTPS LinkedIn profile, GitHub profile and project URL, leaving any blank to skip or clear. Cancel discards the whole edit. Reload for changes to take effect. Links stay in userscript storage until filled. Use only public URLs without secrets. Mixed requests, generic websites, portfolios and text areas stay manual.

Enabled hosts: Greenhouse, Workable, Ashby, Lever, Workday (`myworkdayjobs.com`), SmartRecruiters, iCIMS Pinpoint, Gem, and the Tek4Real and Rezifi careers paths. These are candidate hosts, not a guarantee that every form works. Custom company domains and shadow DOM need future iteration. Embedded supported frames can run the script too.

## Update workflow

Edit `autofill.user.js`, increase `@version`, and publish to `main`. Keep the filename, `@name`, `@namespace` and `@downloadURL` stable. On the phone, use Violentmonkey's Check for updates, then reload the application. Automatic checks also work when enabled; GitHub may briefly cache the previous version. Installed code runs from Violentmonkey's local copy.

## Status and next step

Run `python3 check.py` and `node --check autofill.user.js`. The Firefox fixtures simulate Violentmonkey storage and Gem captions. The December review found distinct LinkedIn and GitHub prompts on Bask Health forms. Project URL matching has fixture coverage only.

Next, after approval to publish 0.2.0, test the update on Android Firefox. Disable the older Job Fill prototype, configure links and reload a Bask application. Check the mixed GitHub or portfolio prompt stays blank. No live submission.
