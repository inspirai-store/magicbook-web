{{/*
Expand the name of the chart.
*/}}
{{- define "magic-book.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "magic-book.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "magic-book.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Generate service-specific name (api, h5, admin)
*/}}
{{- define "magic-book.serviceName" -}}
{{- $serviceName := .name }}
{{- printf "%s-%s" (include "magic-book.fullname" .context) $serviceName | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "magic-book.labels" -}}
helm.sh/chart: {{ include "magic-book.chart" . }}
{{ include "magic-book.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "magic-book.selectorLabels" -}}
app.kubernetes.io/name: {{ include "magic-book.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Determine if migration job should be created
*/}}
{{- define "magic-book.migrationEnabled" -}}
{{- if .Values.migration }}
{{- .Values.migration.enabled | default false }}
{{- else }}
{{- false }}
{{- end }}
{{- end }}

{{/*
Determine if init job should be created
*/}}
{{- define "magic-book.initEnabled" -}}
{{- if .Values.init }}
{{- .Values.init.enabled | default false }}
{{- else }}
{{- false }}
{{- end }}
{{- end }}
