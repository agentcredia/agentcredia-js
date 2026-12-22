# AgentCredia: the browser tag on your own site's path, on CloudFront.
# https://docs.agentcredia.com
#
# This module makes the pieces and does not touch your distribution: add the
# two origins and the two ordered cache behaviours to your own
# aws_cloudfront_distribution from its outputs (README.md shows them).
#
# Give it a provider for us-east-1: Lambda@Edge is made there.
#
# The proxy key is never in your configuration or state. It is in a Secrets
# Manager secret of yours, in us-east-1, whose ARN you give here; only the
# function's role may read it.

terraform {
  required_version = ">= 1.5"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 5.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = ">= 2.4"
    }
  }
}

data "aws_partition" "current" {}

# The tag's files: only the path's prefix is removed, and CloudFront caches the file.
resource "aws_cloudfront_function" "files" {
  name    = "${var.name_prefix}-files"
  comment = "Serves the browser tag's files from a path of this site."
  runtime = "cloudfront-js-2.0"
  publish = true
  code    = file("${path.module}/../files.js")
}

resource "aws_cloudfront_response_headers_policy" "files" {
  name = "${var.name_prefix}-files"
  security_headers_config {
    content_type_options {
      override = true
    }
  }
}

# The tag's sends: what of the browser's request reaches the function, and nothing more.
resource "aws_cloudfront_origin_request_policy" "sends" {
  name = "${var.name_prefix}-sends"
  headers_config {
    header_behavior = "whitelist"
    headers {
      items = ["Host", "Origin", "Sec-Fetch-Site", "User-Agent", "Sec-CH-UA"]
    }
  }
  cookies_config {
    cookie_behavior = "whitelist"
    cookies {
      items = ["ac_session", "ac_token"]
    }
  }
  query_strings_config {
    query_string_behavior = "none"
  }
}

data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com", "edgelambda.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "read_the_proxy_key" {
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [var.proxy_key_secret_arn]
  }
}

resource "aws_iam_role" "sends" {
  name               = "${var.name_prefix}-sends"
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

resource "aws_iam_role_policy_attachment" "sends_logs" {
  role       = aws_iam_role.sends.name
  policy_arn = "arn:${data.aws_partition.current.partition}:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "read_the_proxy_key" {
  name   = "read-the-proxy-key"
  role   = aws_iam_role.sends.id
  policy = data.aws_iam_policy_document.read_the_proxy_key.json
}

data "archive_file" "sends" {
  type        = "zip"
  source_file = "${path.module}/../sends/index.js"
  output_path = "${path.module}/.sends.zip"
}

resource "aws_lambda_function" "sends" {
  function_name    = "${var.name_prefix}-sends"
  description      = "Passes the browser tag's sends on to AgentCredia with the proxy key."
  runtime          = "nodejs22.x"
  handler          = "index.handler"
  memory_size      = 128
  timeout          = 15
  role             = aws_iam_role.sends.arn
  filename         = data.archive_file.sends.output_path
  source_code_hash = data.archive_file.sends.output_base64sha256
  # Lambda@Edge is associated by a published version.
  publish = true
}
