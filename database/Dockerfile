# MariaDB with the current Ubuntu security updates and a gosu built with the
# current Go release (the upstream gosu binary carries an old Go stdlib that
# image scanners flag). Rebuild with `--pull --no-cache` to pick up new fixes.

FROM golang:1 AS gosu
RUN CGO_ENABLED=0 go install -trimpath -ldflags='-s -w' github.com/tianon/gosu@latest

FROM mariadb:13.1.2
COPY --from=gosu /go/bin/gosu /usr/local/bin/gosu
# pebble: a service manager in Ubuntu's base image that MariaDB doesn't use, built with an old Go as well
RUN apt-get update \
    && apt-get upgrade -y \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /usr/bin/pebble \
    && gosu nobody true
