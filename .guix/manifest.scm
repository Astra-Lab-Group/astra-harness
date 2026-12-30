;; .guix/manifest.scm — declarative toolchain for the Astra Harness gates.
;;
;; Packages use explicit module qualifiers; bare names force the reader to know
;; which module exports a symbol (see the gateway's .guix for the measured
;; failures behind that rule). The node runtime comes from this manifest
;; (node-lts = 24.x, the major the desktop pipeline expects); pnpm comes from
;; the astra channel ((astra packages pnpm)), not from a registry lookup.
;;
;; Expanding this list costs every consumer substituted downloads on a cold
;; run — add entries a gate actually invokes, not entries that look tidy.

(packages->manifest
 (list (@ (gnu packages bash) bash)

        (@ (astra packages pnpm) pnpm-11.28) (@ (gnu packages base) coreutils)
       (@ (gnu packages base) findutils)
       (@ (gnu packages base) gnu-make)
       (@ (gnu packages base) patch)
       (@ (gnu packages base) tar)
       (@ (gnu packages compression) gzip)
       (@ (gnu packages gnupg) gnupg)
       (@ (gnu packages lsof) lsof)
       (@ (gnu packages node) node-lts)
       (@ (gnu packages nss) nss-certs)
       (@ (gnu packages python) python)
       (@ (gnu packages rust-apps) ripgrep)
       (@ (gnu packages version-control) git)
       (@ (gnu packages web) jq)))
