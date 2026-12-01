# frozen_string_literal: true

require "kramdown"
require "kramdown-parser-gfm"

module Kramdown
  module Parser
    class PostGFM < GFM
      # Keep the post's parser choice in the Markdown converter's cache key.
      POST_MARKER = "<!-- jekyll:post-math -->\n"

      # Like Pandoc, require non-space characters inside each delimiter and
      # disallow a digit after the closer (e.g. the second price in "$5 and $10").
      INLINE_TEX = /\$(?![\s$])((?:\\[^\n]|[^\\$\n])+?)(?<!\s)\$(?!\d)/
      define_parser(:post_inline_tex, INLINE_TEX, '\$')

      def initialize(source, options)
        super(source.delete_prefix(POST_MARKER), options)
        @span_parsers << :post_inline_tex if source.start_with?(POST_MARKER)
      end

      def parse_post_inline_tex
        @tree.children << ::Kramdown::Element.new(:math, @src[1], nil, category: :span)
        @src.pos += @src.matched_size
      end
    end
  end
end

Jekyll::Hooks.register :site, :after_init do |site|
  site.config["kramdown"]["input"] = "PostGFM"
end

Jekyll::Hooks.register [:documents, :pages], :pre_render do |page|
  next unless page.data["layout"] == "post"
  markdown = page.site.find_converter_instance(Jekyll::Converters::Markdown)
  next unless markdown.matches(page.extname)

  page.data["parsed_inline_tex"] = true
  page.content = Kramdown::Parser::PostGFM::POST_MARKER + page.content
end
