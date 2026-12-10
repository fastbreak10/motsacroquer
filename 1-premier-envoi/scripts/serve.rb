#!/usr/bin/env ruby
# frozen_string_literal: true

# Serveur HTTP statique léger sans dépendance externe (Ruby natif macOS)
# Évite le bug sendfile/Content-Length de WEBrick 1.9 sur macOS récent.
# Usage : ruby scripts/serve.rb [port]

require 'socket'
require 'uri'

ROOT = File.expand_path('..', __dir__)
PORT = (ARGV[0] || 8765).to_i

MIME_TYPES = {
  '.html' => 'text/html; charset=utf-8',
  '.css' => 'text/css; charset=utf-8',
  '.js' => 'application/javascript; charset=utf-8',
  '.mjs' => 'application/javascript; charset=utf-8',
  '.json' => 'application/json; charset=utf-8',
  '.webmanifest' => 'application/manifest+json; charset=utf-8',
  '.png' => 'image/png',
  '.jpg' => 'image/jpeg',
  '.svg' => 'image/svg+xml',
  '.ico' => 'image/x-icon',
  '.txt' => 'text/plain; charset=utf-8',
  '.md' => 'text/markdown; charset=utf-8'
}.freeze

server = TCPServer.new('127.0.0.1', PORT)
$stdout.sync = true
puts "Serveur Mots à croquer actif sur http://127.0.0.1:#{PORT}/ (dossier : #{ROOT})"

loop do
  client = server.accept
  Thread.new(client) do |sock|
    begin
      request_line = sock.gets
      next unless request_line

      method, raw_path, = request_line.split(' ')
      # Consommer les en-têtes
      while (line = sock.gets)
        break if line == "\r\n" || line == "\n"
      end

      if method != 'GET' && method != 'HEAD'
        body = 'Method Not Allowed'
        sock.write("HTTP/1.1 405 Method Not Allowed\r\nContent-Length: #{body.bytesize}\r\nConnection: close\r\n\r\n#{body}")
        next
      end

      clean_path = URI.decode_www_form_component(raw_path.to_s.split('?').first.to_s)
      clean_path = '/index.html' if clean_path == '/' || clean_path.empty?
      target = File.expand_path(File.join(ROOT, clean_path))

      if !target.start_with?(ROOT) || !File.file?(target)
        body = 'Not Found'
        sock.write("HTTP/1.1 404 Not Found\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: #{body.bytesize}\r\nConnection: close\r\n\r\n#{body}")
        next
      end

      data = File.binread(target)
      ext = File.extname(target).downcase
      mime = MIME_TYPES[ext] || 'application/octet-stream'

      headers = [
        'HTTP/1.1 200 OK',
        "Content-Type: #{mime}",
        "Content-Length: #{data.bytesize}",
        'Cache-Control: no-store, no-cache, must-revalidate',
        'Connection: close',
        '',
        ''
      ].join("\r\n")

      sock.write(headers)
      sock.write(data) if method == 'GET'
    rescue StandardError
      # Ignorer les déconnexions client
    ensure
      sock.close rescue nil
    end
  end
end
