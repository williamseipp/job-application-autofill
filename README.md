# Job application autofill

[Install in Violentmonkey](https://raw.githubusercontent.com/williamseipp/job-application-autofill/main/autofill.user.js)

First phone test: open the install link in Firefox and confirm Install. If Firefox displays source instead, copy the link into Violentmonkey's dashboard → + → Install from URL. Reload an application page after installation.

Version 0.1.0 fills empty first, last and full name inputs with **William Seipp**, including fields added after initial page load. It preserves existing values and user edits. It dispatches input/change events for site validation, and never submits forms. Sites can read filled values immediately. William's name is public in this initial version with his authorization; keep other personal information and credentials outside Git.

Enabled hosts: Greenhouse, Workable, Ashby, Lever, Workday (`myworkdayjobs.com`), SmartRecruiters, iCIMS and Pinpoint. These are candidate hosts, not a guarantee that every form works. Custom company domains and shadow DOM need future iteration. Embedded supported frames can run the script too.

## Update workflow

Edit `autofill.user.js`, increase `@version`, and publish to `main`. Keep the filename, `@name`, `@namespace` and `@downloadURL` stable. On the phone, use Violentmonkey's Check for updates, then reload the application. Automatic checks also work when enabled; GitHub may briefly cache the previous version. Installed code runs from Violentmonkey's local copy.

## Status and next step

Desktop Firefox: all 14 fixture checks passed, covering name variants, existing values, excluded fields, input/change events, delayed fields and a cleared field. JavaScript syntax check passed.

First release: verify name filling and version 0.1.0 on Android Firefox. Then publish a version bump and confirm Check for updates delivers it through the same URL. Phone installation and update delivery remain unverified until that test. Disable any older Job Fill prototype while testing to avoid overlapping scripts. Capture failing field labels and the application URL before adding heuristics.

Run `python3 check.py` for the local Firefox fixture checks (requires Firefox). This tests DOM behavior, not the installed mobile extension.
