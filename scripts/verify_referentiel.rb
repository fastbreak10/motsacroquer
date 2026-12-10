#!/usr/bin/env ruby
# frozen_string_literal: true

require 'json'

ROOT = File.expand_path('..', __dir__)
EDITION = '2026-2027'
DATA_DIR = File.join(ROOT, 'data', EDITION)
PDF_TEXT = File.read(File.join(ROOT, 'scripts', 'pdf-extract.txt'), encoding: 'UTF-8')

LEVELS = %w[cp ce1 ce2 cm1 cm2 6e 5e 4e].freeze
EXPECTED_NATURES = ['nom masculin', 'nom féminin', 'adjectif', 'adverbe', 'verbe'].freeze

EXPECTED_ASSETS = [
  'assets/logo/logo-officiel.png',
  'assets/niveaux/cp.png', 'assets/niveaux/ce1.png', 'assets/niveaux/ce2.png',
  'assets/niveaux/cm1.png', 'assets/niveaux/cm2.png', 'assets/niveaux/6e.png',
  'assets/niveaux/5e.png', 'assets/niveaux/4e.png',
  'assets/paliers/palier-1.png', 'assets/paliers/palier-2.png',
  'assets/paliers/palier-3.png', 'assets/paliers/palier-4.png',
  'assets/activites/menu.png', 'assets/activites/dictee.png',
  'assets/activites/salade.png', 'assets/activites/ingredient.png',
  'assets/activites/mystere.png', 'assets/activites/pieges.png',
  'assets/activites/brigade.png', 'assets/activites/erreurs.png',
  'assets/activites/spelling-bee.png', 'assets/activites/a-vos-lettres.png',
  'assets/badges/apprenti.png', 'assets/badges/commis.png',
  'assets/badges/chef-de-partie.png', 'assets/badges/sous-chef.png',
  'assets/badges/chef-etoile.png', 'assets/badges/maitre-des-mots.png',
  'assets/navigation/accueil.png', 'assets/navigation/retour.png',
  'assets/navigation/suivant.png', 'assets/navigation/recommencer.png',
  'assets/navigation/parametres.png', 'assets/navigation/progression.png',
  'assets/navigation/objectifs.png', 'assets/navigation/points.png',
  'assets/navigation/favoris.png', 'assets/navigation/classement.png'
].freeze

errors = []
total_words = 0
ids = {}
pdf_norm = PDF_TEXT.gsub(/\s+/, ' ')

LEVELS.each do |slug|
  path = File.join(DATA_DIR, "#{slug}.json")
  unless File.exist?(path)
    errors << "Fichier manquant : #{path}"
    next
  end

  data = JSON.parse(File.read(path, encoding: 'UTF-8'))
  mots = data['mots']
  errors << "#{slug}: attendu 100 mots, trouvé #{mots.length}" unless mots.length == 100

  paliers = Hash.new(0)
  mots.each_with_index do |m, idx|
    total_words += 1
    paliers[m['palier']] += 1

    errors << "#{slug} ##{idx + 1}: ID dupliqué #{m['id']}" if ids[m['id']]
    ids[m['id']] = true

    errors << "#{slug} ##{idx + 1}: numéro #{m['numero']} != #{idx + 1}" unless m['numero'] == idx + 1
    expected_palier = (idx / 25) + 1
    errors << "#{slug} ##{idx + 1}: palier #{m['palier']} != #{expected_palier}" unless m['palier'] == expected_palier
    errors << "#{slug} ##{idx + 1}: nature invalide #{m['nature']}" unless EXPECTED_NATURES.include?(m['nature'])
    errors << "#{slug} ##{idx + 1}: mot vide" if m['mot'].to_s.strip.empty?
    errors << "#{slug} ##{idx + 1}: définition vide" if m['definition'].to_s.strip.empty?

    # Verify exact sequence "<numero> <mot> <nature> <definition>" exists verbatim in PDF text
    needle = "#{m['numero']} #{m['mot']} #{m['nature']} #{m['definition']}".gsub(/\s+/, ' ')
    unless pdf_norm.include?(needle)
      errors << "#{slug} ##{m['numero']} (#{m['mot']}): non retrouvé à l'identique dans le PDF"
    end
  end

  (1..4).each do |p|
    errors << "#{slug} palier #{p}: attendu 25 mots, trouvé #{paliers[p]}" unless paliers[p] == 25
  end
end

errors << "Total mots #{total_words} != 800" unless total_words == 800

EXPECTED_ASSETS.each do |rel|
  full = File.join(ROOT, rel)
  errors << "Asset manquant : #{rel}" unless File.exist?(full) && File.size(full) > 0
end

if errors.empty?
  puts "VERIFICATION OK: 800/800 mots vérifiés mot-à-mot contre referentiel-officiel.pdf"
  puts "ASSETS OK: #{EXPECTED_ASSETS.length}/#{EXPECTED_ASSETS.length} fichiers PNG présents et non vides"
  exit 0
else
  warn "ECHEC VERIFICATION (#{errors.length} erreur(s)) :"
  errors.first(30).each { |e| warn "  - #{e}" }
  exit 1
end
