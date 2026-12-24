{{- printf "---\n" -}}
{{- printf "title: %q\n" .Title -}}
{{- printf "date: %s\n" (.Date.Format "2006-01-02T15:04:05-07:00") -}}
{{- printf "draft: %t\n" .Draft -}}
{{- with .Params.categories -}}
{{- printf "categories: [%s]\n" (delimit (apply . "printf" "%q" ".") ", ") -}}
{{- end -}}
{{- with .Params.tags -}}
{{- printf "tags: [%s]\n" (delimit (apply . "printf" "%q" ".") ", ") -}}
{{- end -}}
{{- with index .Params "summary" -}}
{{- printf "summary: %q\n" . -}}
{{- end -}}
{{- printf "---\n\n" -}}
{{ strings.TrimLeft "\n" .RawContent }}
