package webui

import "embed"

//go:embed all:dist
var staticFS embed.FS

func StaticFS() embed.FS {
	return staticFS
}
